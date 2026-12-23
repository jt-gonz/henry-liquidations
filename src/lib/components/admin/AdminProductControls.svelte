<script>
	import { resolve } from '$app/paths';
	import { scheduleDelete } from '$lib/stores/adminUndo.js';

	/**
	 * Small admin-only toolbar for one product on the storefront: stock
	 * +/-, an Edit shortcut and Delete (with an undo window). Only rendered
	 * for signed-in admins, but every action is checked again on the server
	 * by POST /api/admin/products/[id].
	 *
	 * A card that stands for a whole set passes `set` and gets one link to all
	 * its pieces: Edit and Delete there would act on a single bundle in the set.
	 *
	 * @type {{
	 *   product: {
	 *     id: string;
	 *     name: string;
	 *     stock_quantity?: number | null;
	 *     in_stock?: boolean;
	 *     bundle_component_ids?: string[] | null;
	 *   };
	 *   onupdate?: (fields: { stock_quantity: number | null, in_stock: boolean, available_quantity: number | null }) => void;
	 *   ondelete?: () => void;
	 *   set?: { slug: string } | null;
	 *   class?: string;
	 * }}
	 */
	let { product, onupdate, ondelete, set = null, class: className = '' } = $props();

	const action =
		'flex min-h-11 w-full items-center justify-center rounded-[var(--radius-sm)] border border-brand-light bg-white px-2 font-semibold hover:border-brand-dark disabled:opacity-40';
	const stepper =
		'flex min-h-11 w-9 shrink-0 @xs:w-11 items-center justify-center text-xl leading-none font-semibold hover:bg-brand-bg disabled:opacity-30';

	let isBundle = $derived((product.bundle_component_ids?.length ?? 0) > 0);
	let tracksCount = $derived(
		!isBundle && product.stock_quantity !== null && product.stock_quantity !== undefined
	);

	// Local copy so the count updates immediately after a save, even where
	// the parent page doesn't re-render from the change. Tagged with the
	// product id so it's ignored once the parent shows a different product
	// (e.g. switching pieces on a set's page).
	let saved = $state(
		/** @type {{ id: string, stock_quantity: number | null, in_stock: boolean } | null} */ (null)
	);
	let current = $derived(saved?.id === product.id ? saved : null);
	let stock = $derived(current ? current.stock_quantity : (product.stock_quantity ?? null));
	let inStock = $derived(current ? current.in_stock : !!product.in_stock);

	let busy = $state(false);
	let errorMsg = $state('');

	/** @param {Record<string, unknown>} payload */
	async function send(payload) {
		busy = true;
		errorMsg = '';
		try {
			const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
			const p = body.product;
			saved = { id: product.id, stock_quantity: p.stock_quantity, in_stock: p.in_stock };
			onupdate?.({
				stock_quantity: p.stock_quantity,
				in_stock: p.in_stock,
				available_quantity: p.stock_quantity
			});
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Something went wrong.';
		} finally {
			busy = false;
		}
	}

	/** @param {MouseEvent} event */
	function stop(event) {
		// Cards wrap content in a link; keep clicks here from navigating.
		event.preventDefault();
		event.stopPropagation();
	}

	/** @param {MouseEvent} event @param {number} delta */
	function step(event, delta) {
		stop(event);
		send({ action: 'adjust_stock', delta });
	}

	/** @param {MouseEvent} event */
	function toggleInStock(event) {
		stop(event);
		send({ action: 'set_in_stock', in_stock: !inStock });
	}

	/** @param {MouseEvent} event */
	function remove(event) {
		stop(event);
		if (!confirm(`Delete "${product.name}"? You'll have a few seconds to undo.`)) return;
		ondelete?.();
		scheduleDelete(product.id, product.name);
	}
</script>

<!-- Two even rows on a card, one row where there is room (product page, wide
     cards). Every kind of product fills the same rows, so cards stay level. -->
<div
	class="@container rounded-[var(--radius-md)] bg-brand-bg p-1.5 text-sm text-brand-dark ring-1 ring-brand-light {className}"
	role="group"
	aria-label="Admin controls for {product.name}"
>
	{#if set}
		<a
			href="{resolve('/admin/inventory')}?set={encodeURIComponent(set.slug)}"
			data-sveltekit-preload-data="off"
			class={action}
			onclick={(e) => e.stopPropagation()}>Edit prices and stock in this set</a
		>
	{:else}
		<div class="grid grid-cols-2 gap-1.5 @xs:grid-cols-[1fr_auto_auto]">
			<div class="col-span-2 @xs:col-span-1">
				{#if tracksCount}
					<div
						class="flex min-h-11 items-center justify-between rounded-[var(--radius-sm)] border border-brand-light bg-white"
					>
						<button
							type="button"
							class={stepper}
							onclick={(e) => step(e, -1)}
							disabled={busy || (stock ?? 0) <= 0}
							aria-label="Reduce stock by one">−</button
						>
						<span
							class="text-center font-semibold whitespace-nowrap tabular-nums"
							aria-live="polite">{stock} in stock</span
						>
						<button
							type="button"
							class={stepper}
							onclick={(e) => step(e, 1)}
							disabled={busy}
							aria-label="Increase stock by one">+</button
						>
					</div>
				{:else if isBundle}
					<p class="flex min-h-11 items-center justify-center px-2 text-center @xs:justify-start">
						Stock follows its pieces
					</p>
				{:else}
					<button type="button" class={action} onclick={toggleInStock} disabled={busy}>
						{inStock ? 'Mark sold' : 'Mark in stock'}
					</button>
				{/if}
			</div>
			<a
				href={resolve('/admin/edit/[id]', { id: product.id })}
				data-sveltekit-preload-data="off"
				class="{action} @xs:px-5"
				onclick={(e) => e.stopPropagation()}>Edit</a
			>
			<button type="button" class="{action} text-red-700 @xs:px-5" onclick={remove} disabled={busy}
				>Delete</button
			>
		</div>
	{/if}

	{#if errorMsg}
		<p class="px-1 pt-1.5 text-red-700" role="alert">{errorMsg}</p>
	{/if}
</div>
