<script>
	import { resolve } from '$app/paths';
	import { scheduleDelete } from '#lib/stores/adminUndo.js';

	/**
	 * Small admin-only toolbar for one product on the storefront: stock
	 * +/-, an Edit shortcut and Delete (with an undo window). Only rendered
	 * for signed-in admins, but every action is checked again on the server
	 * by POST /api/admin/products/[id].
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
	 *   class?: string;
	 * }}
	 */
	let { product, onupdate, ondelete, class: className = '' } = $props();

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

<div
	class="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-amber-500 bg-amber-50 px-2 py-1.5 text-xs text-amber-900 {className}"
	role="group"
	aria-label="Admin controls for {product.name}"
>
	<span class="font-semibold tracking-wide uppercase">Admin</span>

	{#if tracksCount}
		<div class="flex items-center gap-1" aria-label="Stock">
			<button
				type="button"
				class="flex h-7 w-7 items-center justify-center rounded border border-amber-400 bg-white font-bold hover:bg-amber-100 disabled:opacity-40"
				onclick={(e) => step(e, -1)}
				disabled={busy || (stock ?? 0) <= 0}
				aria-label="Reduce stock by one">−</button
			>
			<span class="min-w-[3.5rem] text-center tabular-nums" aria-live="polite"
				>{stock} in stock</span
			>
			<button
				type="button"
				class="flex h-7 w-7 items-center justify-center rounded border border-amber-400 bg-white font-bold hover:bg-amber-100 disabled:opacity-40"
				onclick={(e) => step(e, 1)}
				disabled={busy}
				aria-label="Increase stock by one">+</button
			>
		</div>
	{:else if isBundle}
		<span class="text-amber-800" title="A bundle's stock is the lowest stock of its pieces"
			>Stock from pieces</span
		>
	{:else}
		<button
			type="button"
			class="rounded border border-amber-400 bg-white px-2 py-1 hover:bg-amber-100 disabled:opacity-40"
			onclick={toggleInStock}
			disabled={busy}
		>
			{inStock ? 'Mark sold out' : 'Mark in stock'}
		</button>
	{/if}

	<span class="ml-auto flex items-center gap-1.5">
		<a
			href={resolve('/admin/edit/[id]', { id: product.id })}
			data-sveltekit-preload-data="false"
			class="rounded border border-amber-400 bg-white px-2 py-1 hover:bg-amber-100"
			onclick={(e) => e.stopPropagation()}>Edit</a
		>
		<button
			type="button"
			class="rounded border border-red-300 bg-white px-2 py-1 text-red-700 hover:bg-red-50 disabled:opacity-40"
			onclick={remove}
			disabled={busy}>Delete</button
		>
	</span>

	{#if errorMsg}
		<p class="w-full text-red-700" role="alert">{errorMsg}</p>
	{/if}
</div>
