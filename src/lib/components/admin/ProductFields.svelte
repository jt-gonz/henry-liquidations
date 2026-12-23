<!--
	Fields shared by the add and edit product forms, plus their save bar.
	Phones read top to bottom: photos, name, price and stock, category, details.
-->
<script>
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ImageManager from './ImageManager.svelte';
	import ColorPicker from './ColorPicker.svelte';
	import { field, hint, label, outlineButton, panel, primaryButton } from './styles.js';

	/**
	 * `product` is absent when adding. `form` only matters when the page loads with
	 * a failed save's answer.
	 *
	 * @type {{
	 *   product?: any,
	 *   form?: any,
	 *   categories: { id: string, value: string, label: string }[],
	 *   images: any[],
	 *   colors: string[],
	 *   busy: boolean,
	 *   submitLabel: string
	 * }}
	 */
	let {
		product,
		form,
		categories,
		images = $bindable(),
		colors = $bindable(),
		busy,
		submitLabel
	} = $props();

	let isBundle = $derived((product?.bundle_component_ids?.length ?? 0) > 0);

	const originalStock = untrack(() => product?.stock_quantity ?? '');

	// Filled once and then owned by the inputs: Svelte would otherwise put the
	// saved values back over what was typed when a save fails.
	let typed = $state(
		untrack(() => {
			const category = form?.category ?? product?.category ?? '';
			return {
				name: form?.name ?? product?.name ?? '',
				price: form?.price ?? product?.price ?? '',
				stock: product?.stock_quantity ?? '',
				category: categories.some((c) => c.value === category) ? category : '',
				description: form?.description ?? product?.description ?? '',
				width: product?.dimensions?.width ?? '',
				height: product?.dimensions?.height ?? '',
				depth: product?.dimensions?.depth ?? '',
				unit: product?.dimensions?.unit ?? 'in'
			};
		})
	);

	const heading = 'mb-3 text-lg font-bold text-brand-dark';
	const optional = 'text-sm font-normal tracking-normal text-brand-mid-text';
	const sizes = /** @type {const} */ ([
		['width', 'Width'],
		['height', 'Height'],
		['depth', 'Depth']
	]);
</script>

<div
	class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] [&_input]:scroll-mb-28 [&_select]:scroll-mb-28 [&_textarea]:scroll-mb-28"
>
	<section class="{panel} min-w-0 lg:col-start-1 lg:row-start-1" aria-labelledby="photos-heading">
		<h2 id="photos-heading" class={heading}>Photos</h2>
		<ImageManager bind:items={images} />
	</section>

	<section
		class="{panel} min-w-0 self-start lg:col-start-2 lg:row-span-2 lg:row-start-1"
		aria-labelledby="basics-heading"
	>
		<h2 id="basics-heading" class={heading}>Name and price</h2>
		<div class="space-y-4">
			<div>
				<label for="name" class={label}>Name</label>
				<input
					id="name"
					name="name"
					type="text"
					required
					autocomplete="off"
					autocapitalize="words"
					bind:value={typed.name}
					class="{field} mt-1.5"
				/>
			</div>

			<div>
				<div class="grid grid-cols-2 gap-3">
					<div class="min-w-0">
						<label for="price" class={label}>Price</label>
						<div class="relative mt-1.5">
							<span
								class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-brand-mid-text"
								aria-hidden="true">$</span
							>
							<input
								id="price"
								name="price"
								type="number"
								inputmode="decimal"
								step="0.01"
								min="0"
								required
								bind:value={typed.price}
								class="{field} !pl-7"
							/>
						</div>
					</div>
					<div class="min-w-0">
						{#if isBundle}
							<span class={label}>Stock</span>
							<p
								class="mt-1.5 flex min-h-12 items-center rounded-[var(--radius-md)] border border-brand-light bg-brand-bg px-3 text-sm text-brand-dark sm:min-h-11"
							>
								Follows pieces
							</p>
						{:else}
							<!-- Lets the server tell a changed count from one that was only shown. -->
							<input type="hidden" name="original_stock" value={originalStock} />
							<label for="stock_quantity" class={label}>Stock</label>
							<input
								id="stock_quantity"
								name="stock_quantity"
								type="number"
								inputmode="numeric"
								step="1"
								min="0"
								aria-describedby="stock-hint"
								bind:value={typed.stock}
								class="{field} mt-1.5"
							/>
						{/if}
					</div>
				</div>
				<p id="stock-hint" class={hint}>
					{#if isBundle}
						This is a bundle, so its stock follows its pieces. Change their counts in
						<a href={resolve('/admin/inventory')} class="font-semibold text-brand-dark underline"
							>Inventory</a
						>.
					{:else if !product}
						Leave stock empty for a one-of-a-kind item. It shows as sold once someone buys it.
					{:else if product.stock_quantity === null && !product.in_stock}
						This item is marked sold. Leave stock empty to keep it sold, or enter 1 to sell it
						again.
					{:else}
						Leave stock empty for a one-of-a-kind item. Saving it empty keeps it
						{product.in_stock ? 'in stock' : 'sold'}, and it shows as sold once someone buys it.
					{/if}
				</p>
			</div>

			<div>
				<label for="category" class={label}>Category</label>
				<select
					id="category"
					name="category"
					required
					bind:value={typed.category}
					class="{field} mt-1.5"
				>
					<option value="">Choose a category</option>
					{#each categories as cat (cat.id)}
						<option value={cat.value}>{cat.label}</option>
					{/each}
				</select>
			</div>
		</div>
	</section>

	<div class="min-w-0 space-y-4 lg:col-start-1 lg:row-start-2 lg:space-y-6">
		<section class={panel}>
			<h2 class={heading}>
				<label for="description">Description</label>
				<span class={optional}>(optional)</span>
			</h2>
			<textarea
				id="description"
				name="description"
				rows="5"
				bind:value={typed.description}
				class={field}
			></textarea>
		</section>

		<section class={panel} aria-labelledby="size-heading">
			<h2 id="size-heading" class={heading}>Size <span class={optional}>(optional)</span></h2>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
				{#each sizes as [key, text] (key)}
					<div class="min-w-0">
						<label for="dim_{key}" class={label}>{text}</label>
						<!-- Any step, so a saved size such as 27.25 does not block saving. -->
						<input
							id="dim_{key}"
							name="dim_{key}"
							type="number"
							inputmode="decimal"
							step="any"
							min="0"
							bind:value={typed[key]}
							class="{field} mt-1.5"
						/>
					</div>
				{/each}
				<div class="min-w-0">
					<label for="dim_unit" class={label}>Unit</label>
					<select id="dim_unit" name="dim_unit" bind:value={typed.unit} class="{field} mt-1.5">
						<option value="in">inches</option>
						<option value="cm">cm</option>
						<option value="ft">feet</option>
					</select>
				</div>
			</div>
		</section>

		<section class={panel} aria-labelledby="colors-heading">
			<h2 id="colors-heading" class={heading}>Colors <span class={optional}>(optional)</span></h2>
			<ColorPicker bind:colors />
		</section>
	</div>
</div>

<!-- Sticky rather than fixed, so it never covers the last field. -->
<div
	class="sticky bottom-0 z-20 -mx-4 mt-4 flex gap-3 border-t border-brand-light bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:justify-end sm:px-6 lg:mx-0 lg:mt-6 lg:px-0"
>
	<a href={resolve('/admin/inventory')} class="{outlineButton} !min-h-12 sm:!min-h-11">Cancel</a>
	<button
		type="submit"
		disabled={busy}
		aria-busy={busy}
		class="{primaryButton} !min-h-12 flex-1 sm:!min-h-11 sm:min-w-44 sm:flex-none"
	>
		{#if busy}
			<span
				class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
				aria-hidden="true"
			></span>
			Saving
		{:else}
			{submitLabel}
		{/if}
	</button>
</div>
