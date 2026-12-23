<!-- Admin Inventory -->
<script>
	import { enhance } from '$app/forms';

	let { data, form } = $props();

	/** @type {any[]} */
	let products = $derived(data.products ?? []);

	let search = $state('');
	let categoryFilter = $state('all');
	let stockFilter = $state('all');

	const PAGE_SIZE = 25;
	let page = $state(1);

	let categories = $derived(Array.from(new Set(products.map((p) => p.category))).sort());

	let filtered = $derived(
		products.filter((p) => {
			if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
			if (stockFilter === 'low') {
				if (p.available_quantity === null || p.available_quantity > 3 || p.available_quantity === 0)
					return false;
			} else if (stockFilter === 'out') {
				if (p.in_stock) return false;
			} else if (stockFilter === 'in') {
				if (!p.in_stock) return false;
			}
			if (search.trim()) {
				const q = search.trim().toLowerCase();
				if (!p.name.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) return false;
			}
			return true;
		})
	);

	// Reset to page 1 whenever the filtered set changes shape (new search,
	// category, or stock filter) so the user isn't stranded on a page past
	// the end of a now-smaller result set.
	$effect(() => {
		filtered;
		page = 1;
	});

	let totalPages = $derived(Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
	let paginated = $derived(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));

	let totals = $derived({
		total: products.length,
		inStock: products.filter((p) => p.in_stock).length,
		outOfStock: products.filter((p) => !p.in_stock).length,
		lowStock: products.filter(
			(p) => p.available_quantity !== null && p.available_quantity > 0 && p.available_quantity <= 3
		).length
	});

	/** @type {Record<string, string>} */
	let quantityDrafts = $state({});

	/** @param {any} product */
	function draftValue(product) {
		return quantityDrafts[product.id] ?? product.stock_quantity ?? '';
	}
</script>

<svelte:head>
	<title>Inventory | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
		<h1 class="text-3xl font-extrabold text-brand-dark">Inventory</h1>
	</div>

	{#if form?.error}
		<div class="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{form.error}</div>
	{/if}
	{#if form?.deleted}
		<div class="mb-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-700">
			Product deleted successfully.
		</div>
	{/if}

	<!-- Summary -->
	<div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
		<div class="rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<div class="text-2xl font-bold text-brand-dark">{totals.total}</div>
			<div class="text-xs text-brand-mid-text">Products</div>
		</div>
		<div class="rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<div class="text-2xl font-bold text-green-700">{totals.inStock}</div>
			<div class="text-xs text-brand-mid-text">In Stock</div>
		</div>
		<div class="rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<div class="text-2xl font-bold text-red-700">{totals.outOfStock}</div>
			<div class="text-xs text-brand-mid-text">Out of Stock</div>
		</div>
		<div class="rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<div class="text-2xl font-bold text-amber-600">{totals.lowStock}</div>
			<div class="text-xs text-brand-mid-text">Low Stock (&le;3)</div>
		</div>
	</div>

	<!-- Filters -->
	<div class="mb-4 flex flex-wrap gap-3">
		<input
			type="text"
			placeholder="Search name or slug…"
			bind:value={search}
			class="min-h-11 min-w-[220px] flex-1 rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
		/>
		<select
			bind:value={categoryFilter}
			class="min-h-11 rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
		>
			<option value="all">All categories</option>
			{#each categories as cat}
				<option value={cat}>{cat}</option>
			{/each}
		</select>
		<select
			bind:value={stockFilter}
			class="min-h-11 rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
		>
			<option value="all">All stock</option>
			<option value="in">In stock</option>
			<option value="low">Low stock (&le;3)</option>
			<option value="out">Out of stock</option>
		</select>
	</div>

	<p class="mb-2 text-xs text-brand-mid-text">Showing {filtered.length} of {products.length}</p>

	<div class="overflow-x-auto rounded-[var(--radius-xl)] bg-white ring-1 ring-brand-light">
		<table class="min-w-full divide-y divide-brand-light max-sm:block">
			<thead class="bg-brand-bg max-sm:hidden">
				<tr>
					<th class="py-3 pr-3 pl-4 text-left text-sm font-bold text-brand-dark sm:pl-6">Product</th
					>
					<th class="hidden px-3 py-3 text-left text-sm font-bold text-brand-dark sm:table-cell"
						>Category</th
					>
					<th class="hidden px-3 py-3 text-left text-sm font-bold text-brand-dark sm:table-cell"
						>Price</th
					>
					<th class="px-3 py-3 text-left text-sm font-bold text-brand-dark">Stock</th>
					<th class="px-3 py-3 text-left text-sm font-bold text-brand-dark">Status</th>
					<th class="relative px-3 py-3"><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody class="divide-y divide-brand-light bg-white max-sm:block">
				{#if paginated.length === 0}
					<tr>
						<td colspan="6" class="px-4 py-8 text-center text-sm text-brand-mid-text">
							No products match those filters.
						</td>
					</tr>
				{:else}
					{#each paginated as product (product.id)}
						<tr
							class="max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:px-4 max-sm:py-3"
						>
							<td class="max-sm:w-full max-sm:pb-3 sm:py-3 sm:pr-3 sm:pl-6">
								<div class="flex items-center gap-3">
									<div
										class="h-10 w-10 flex-shrink-0 overflow-hidden rounded-md border border-brand-light bg-brand-bg"
									>
										{#if product.image_url?.[0]}
											<img src={product.image_url[0]} alt="" class="h-full w-full object-cover" />
										{/if}
									</div>
									<div class="min-w-0">
										<a
											href="/admin/edit/{product.id}"
											class="block text-sm font-bold text-brand-dark hover:text-brand-dark"
										>
											{product.name}
										</a>
										{#if product.is_bundle}
											<div class="text-xs text-brand-mid-text">
												Bundle of: {product.component_names.join(', ')}
											</div>
										{/if}
									</div>
								</div>
							</td>
							<td class="hidden px-3 py-3 text-sm text-brand-mid-text sm:table-cell"
								>{product.category}</td
							>
							<td class="hidden px-3 py-3 text-sm font-medium text-brand-dark sm:table-cell">
								${Number(product.price).toFixed(2)}
							</td>
							<td class="sm:px-3 sm:py-3">
								{#if product.is_bundle}
									<span
										class="text-sm text-brand-mid-text"
										title="Computed from component stock — not directly editable"
									>
										{product.available_quantity} (auto)
									</span>
								{:else if product.stock_quantity !== null}
									<form
										method="POST"
										action="?/updateQuantity"
										class="flex items-center gap-2"
										use:enhance
									>
										<input type="hidden" name="id" value={product.id} />
										<input
											type="number"
											name="quantity"
											min="0"
											value={draftValue(product)}
											oninput={(e) =>
												(quantityDrafts = {
													...quantityDrafts,
													[product.id]: /** @type {HTMLInputElement} */ (e.target).value
												})}
											class="min-h-11 w-20 rounded-md border border-brand-light px-2 py-1 text-sm shadow-sm focus:border-brand-action focus:ring-brand-action focus:outline-none"
										/>
										<button
											type="submit"
											class="min-h-11 rounded-md bg-brand-action px-3 text-sm font-medium text-white hover:bg-brand-action-hover"
										>
											Save
										</button>
									</form>
								{:else}
									<form method="POST" action="?/toggleInStock" use:enhance>
										<input type="hidden" name="id" value={product.id} />
										<input type="hidden" name="in_stock" value={(!product.in_stock).toString()} />
										<button
											type="submit"
											class="min-h-11 text-sm font-medium text-brand-mid-text underline hover:text-brand-dark"
										>
											Mark {product.in_stock ? 'sold' : 'in stock'}
										</button>
									</form>
								{/if}
							</td>
							<td class="sm:px-3 sm:py-3">
								{#if product.in_stock}
									<span
										class="inline-flex items-center rounded-full bg-green-50 px-2 py-1 text-xs font-medium whitespace-nowrap text-green-700 ring-1 ring-green-600/20 ring-inset"
									>
										In Stock
									</span>
								{:else}
									<span
										class="inline-flex items-center rounded-full bg-red-50 px-2 py-1 text-xs font-medium whitespace-nowrap text-red-700 ring-1 ring-red-600/10 ring-inset"
									>
										Sold
									</span>
								{/if}
							</td>
							<td
								class="text-right text-sm font-medium whitespace-nowrap max-sm:ml-auto sm:px-3 sm:py-3"
							>
								<form method="POST" action="?/delete" class="inline" use:enhance>
									<input type="hidden" name="id" value={product.id} />
									<button
										type="submit"
										class="min-h-11 text-red-700 underline-offset-2 hover:underline"
										onclick={(e) => {
											if (!confirm(`Delete "${product.name}"?`)) e.preventDefault();
										}}
									>
										Delete<span class="sr-only">, {product.name}</span>
									</button>
								</form>
							</td>
						</tr>
					{/each}
				{/if}
			</tbody>
		</table>
	</div>

	{#if totalPages > 1}
		<div class="mt-4 flex items-center justify-center gap-3">
			<button
				type="button"
				disabled={page <= 1}
				onclick={() => (page = Math.max(1, page - 1))}
				class="rounded-md border border-brand-light px-3 py-1.5 text-sm font-medium text-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
			>
				Prev
			</button>
			<span class="text-sm text-brand-mid-text">Page {page} of {totalPages}</span>
			<button
				type="button"
				disabled={page >= totalPages}
				onclick={() => (page = Math.min(totalPages, page + 1))}
				class="rounded-md border border-brand-light px-3 py-1.5 text-sm font-medium text-brand-dark disabled:cursor-not-allowed disabled:opacity-40"
			>
				Next
			</button>
		</div>
	{/if}
</div>
