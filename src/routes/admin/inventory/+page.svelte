<!-- Admin Inventory -->
<script>
	import { enhance } from '$app/forms';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import {
		dangerButton,
		field,
		label,
		outlineButton,
		panel,
		primaryButton
	} from '$lib/components/admin/styles.js';

	let { data, form } = $props();

	const STEP = 50;
	const LOW = 3;
	const stockOptions = [
		{ value: 'all', text: 'All' },
		{ value: 'in', text: 'In stock' },
		{ value: 'low', text: 'Low' },
		{ value: 'sold', text: 'Sold' }
	];

	/** @param {URL} url */
	const readFilters = (url) => ({
		q: url.searchParams.get('q') ?? '',
		category: url.searchParams.get('category') || 'all',
		stock: stockOptions.some((o) => o.value === url.searchParams.get('stock'))
			? /** @type {string} */ (url.searchParams.get('stock'))
			: 'all'
	});

	let filters = $state(readFilters(page.url));
	let limit = $state(STEP);

	// Keeps "Show more" when coming back from a product.
	export const snapshot = {
		capture: () => limit,
		restore: (/** @type {number} */ value) => (limit = value)
	};

	// Links and Back change the URL under us. Our own goto calls are skipped so
	// a slow one can't overwrite what is being typed.
	afterNavigate(({ type, to }) => {
		if (type === 'goto' || type === 'form' || !to) return;
		filters = readFilters(to.url);
	});

	function filtersChanged() {
		limit = STEP;
		const url = new URL(page.url);
		for (const [key, value] of Object.entries(filters)) {
			if (value && value !== 'all') url.searchParams.set(key, value);
			else url.searchParams.delete(key);
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, new query
		goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	function clearFilters() {
		filters = { q: '', category: 'all', stock: 'all' };
		filtersChanged();
	}

	/** @type {any[]} */
	let products = $derived(data.products ?? []);
	let setSlug = $derived(page.url.searchParams.get('set'));
	let setName = $derived(
		products.find((p) => p.product_sets?.slug === setSlug)?.product_sets.name ?? ''
	);
	let setMissing = $derived(Boolean(setSlug) && !setName);

	// A set is its bundles plus every piece they are built from.
	let scope = $derived.by(() => {
		if (!setSlug) return products;
		const members = products.filter((p) => p.product_sets?.slug === setSlug);
		const ids = new Set(members.flatMap((p) => [p.id, ...(p.bundle_component_ids ?? [])]));
		return products.filter((p) => ids.has(p.id));
	});

	/** @param {string} value */
	const categoryName = (value) => data.categoryLabels?.[value] ?? value;

	let categories = $derived(
		Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort((a, b) =>
			categoryName(a).localeCompare(categoryName(b))
		)
	);

	/** @param {any} p */
	const isLow = (p) =>
		p.available_quantity !== null && p.available_quantity > 0 && p.available_quantity <= LOW;

	// Low and Sold leave bundles out: their pieces are what gets restocked, and
	// the Overview counts them the same way.
	let filtered = $derived.by(() => {
		const q = filters.q.trim().toLowerCase();
		return scope.filter((p) => {
			if (filters.category !== 'all' && p.category !== filters.category) return false;
			if (filters.stock === 'low' && (p.is_bundle || !isLow(p))) return false;
			if (filters.stock === 'sold' && (p.is_bundle || p.in_stock)) return false;
			if (filters.stock === 'in' && !p.in_stock) return false;
			return !q || p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q);
		});
	});

	let groups = $derived.by(() => {
		if (!setSlug) return [{ title: '', total: filtered.length, rows: filtered.slice(0, limit) }];
		const sets = filtered.filter((p) => p.is_bundle);
		const pieces = filtered.filter((p) => !p.is_bundle);
		return [
			{ title: 'Sets', total: sets.length, rows: sets.slice(0, limit) },
			{
				title: 'Single pieces',
				total: pieces.length,
				rows: pieces.slice(0, Math.max(0, limit - sets.length))
			}
		].filter((g) => g.total > 0);
	});

	let filtering = $derived(
		Boolean(filters.q.trim()) || filters.category !== 'all' || filters.stock !== 'all'
	);

	/** Typed counts that haven't been saved yet. @type {Record<string, string>} */
	let drafts = $state({});
	/** @type {Record<string, boolean>} */
	let busy = $state({});
	/** @type {Record<string, string>} */
	let rowErrors = $state({});

	/** @param {any} p */
	const isDirty = (p) => p.id in drafts && drafts[p.id] !== String(p.stock_quantity);

	/**
	 * @param {string} id
	 * @returns {import('@sveltejs/kit').SubmitFunction}
	 */
	const saveStock = (id) => () => {
		busy[id] = true;
		delete rowErrors[id];
		return async ({ result, update }) => {
			// Without reset: false the count box would jump back to its old value.
			await update({ reset: false });
			delete busy[id];
			if (result.type === 'success') delete drafts[id];
			else if (result.type === 'failure') rowErrors[id] = String(result.data?.error ?? '');
		};
	};

	const stepper =
		'flex w-11 shrink-0 items-center justify-center text-xl font-semibold text-brand-dark hover:bg-brand-bg disabled:opacity-30';
</script>

<svelte:head>
	<title>{setName || 'Inventory'} | Admin | Henry's Liquidation Store</title>
</svelte:head>

{#snippet addProduct()}
	<a href={resolve('/admin/add')} class={primaryButton}>Add product</a>
{/snippet}

{#snippet row(/** @type {any} */ p)}
	{@const dirty = p.stock_quantity !== null && !p.is_bundle && isDirty(p)}
	{@const price = `$${Number(p.price).toFixed(2)}`}
	<li
		class="grid grid-cols-[3.5rem_minmax(0,1fr)_4.25rem_4.25rem] items-center gap-x-2 gap-y-3 px-3 py-3 sm:px-4 @3xl:grid-cols-[3.5rem_minmax(0,1fr)_6rem_13rem_4.25rem_4.25rem] @3xl:gap-x-3"
	>
		<div
			class="h-14 w-14 self-start overflow-hidden rounded-[var(--radius-sm)] border border-brand-light bg-brand-bg @3xl:self-center"
		>
			{#if p.image_url?.[0]}
				<img src={p.image_url[0]} alt="" loading="lazy" class="h-full w-full object-cover" />
			{/if}
		</div>

		<div class="col-span-3 min-w-0 pl-1 @3xl:col-span-1 @3xl:pl-0">
			<a
				href={resolve('/admin/edit/[id]', { id: p.id })}
				class="line-clamp-2 font-semibold break-words text-brand-dark hover:text-brand-red"
				>{p.name}</a
			>
			{#if p.is_bundle && p.component_names.length}
				<p class="truncate text-sm text-brand-mid-text">{p.component_names.join(', ')}</p>
			{/if}
			<div class="mt-0.5 flex flex-wrap items-center gap-x-3">
				<span class="font-semibold text-brand-red tabular-nums @3xl:hidden">{price}</span>
				{#if !p.in_stock}
					<StatusPill tone="bad">Sold</StatusPill>
				{:else if isLow(p)}
					<StatusPill tone="warn">{p.available_quantity} left</StatusPill>
				{:else}
					<StatusPill tone="good">In stock</StatusPill>
				{/if}
			</div>
		</div>

		<span class="hidden text-right font-semibold text-brand-red tabular-nums @3xl:block"
			>{price}</span
		>

		<div class="col-span-2 min-w-0 @3xl:col-span-1">
			{#if p.is_bundle}
				<p class="flex min-h-11 items-center text-sm text-brand-mid-text">
					Stock follows its pieces
				</p>
			{:else if p.stock_quantity !== null}
				<form
					id="stock-{p.id}"
					method="POST"
					action="?/updateQuantity"
					use:enhance={saveStock(p.id)}
					class="flex h-11 overflow-hidden rounded-[var(--radius-md)] border border-brand-mid bg-white focus-within:border-brand-dark"
				>
					<input type="hidden" name="id" value={p.id} />
					<!-- First in the form, so Enter saves the typed count rather than pressing minus. -->
					<button type="submit" class="sr-only" tabindex="-1" aria-hidden="true" disabled={!dirty}
						>Save</button
					>
					<button
						type="submit"
						formaction="?/adjustQuantity"
						name="delta"
						value="-1"
						class={stepper}
						disabled={busy[p.id] || dirty || p.stock_quantity <= 0}
						aria-label="Reduce stock of {p.name} by one">−</button
					>
					<input
						type="number"
						name="quantity"
						inputmode="numeric"
						min="0"
						step="1"
						required
						aria-label="Number in stock, {p.name}"
						bind:value={
							() => drafts[p.id] ?? p.stock_quantity, (v) => (drafts[p.id] = String(v ?? ''))
						}
						class="w-full min-w-0 [appearance:textfield] border-0 border-x border-brand-light p-0 text-center text-base font-semibold tabular-nums focus:ring-2 focus:ring-brand-dark focus:ring-inset [&::-webkit-inner-spin-button]:appearance-none"
					/>
					<button
						type="submit"
						formaction="?/adjustQuantity"
						name="delta"
						value="1"
						class={stepper}
						disabled={busy[p.id] || dirty}
						aria-label="Increase stock of {p.name} by one">+</button
					>
				</form>
			{:else}
				<form method="POST" action="?/toggleInStock" use:enhance={saveStock(p.id)}>
					<input type="hidden" name="id" value={p.id} />
					<input type="hidden" name="in_stock" value={(!p.in_stock).toString()} />
					<button type="submit" class="{outlineButton} w-full" disabled={busy[p.id]}>
						{p.in_stock ? 'Mark sold' : 'Mark in stock'}
					</button>
				</form>
			{/if}
		</div>

		<!-- While a typed count is unsaved, Save and Cancel take these two places. -->
		{#if dirty}
			<button type="submit" form="stock-{p.id}" class="{primaryButton} !px-0" disabled={busy[p.id]}
				>Save</button
			>
			<button type="button" class="{outlineButton} !px-0" onclick={() => delete drafts[p.id]}
				>Cancel</button
			>
		{:else}
			<a href={resolve('/admin/edit/[id]', { id: p.id })} class="{outlineButton} !px-0"
				>Edit<span class="sr-only">, {p.name}</span></a
			>
			<form method="POST" action="?/delete" use:enhance>
				<input type="hidden" name="id" value={p.id} />
				<button
					type="submit"
					class="{dangerButton} w-full !px-0"
					onclick={(e) => {
						if (!confirm(`Delete "${p.name}"? This can't be undone.`)) e.preventDefault();
					}}
				>
					Delete<span class="sr-only">, {p.name}</span>
				</button>
			</form>
		{/if}

		{#if rowErrors[p.id]}
			<p class="col-span-full text-sm text-red-700" role="alert">{rowErrors[p.id]}</p>
		{/if}
	</li>
{/snippet}

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title={setSlug ? setName || 'Set not found' : 'Inventory'}
		back={setSlug ? { href: '/admin/inventory', label: 'All inventory' } : undefined}
		actions={setSlug ? undefined : addProduct}
	/>

	{#if form?.error}
		<Notice tone="error">{form.error}</Notice>
	{/if}
	{#if form?.deleted}
		<Notice tone="success">Product deleted.</Notice>
	{/if}

	{#if data.loadFailed}
		<Notice tone="error">The products didn't load. Reload the page to try again.</Notice>
	{:else if setMissing}
		<div class={panel}>
			<p class="text-brand-dark">There is no set called "{setSlug}". It may have been removed.</p>
			<a href={resolve('/admin/inventory')} class="{outlineButton} mt-4">See all inventory</a>
		</div>
	{:else}
		<!-- One set is a handful of rows, so it needs no search. -->
		{#if !setSlug}
			<search class="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_14rem_20rem]">
				<div>
					<label for="inv-search" class={label}>Search by name</label>
					<input
						id="inv-search"
						type="search"
						autocomplete="off"
						enterkeyhint="search"
						bind:value={filters.q}
						oninput={filtersChanged}
						onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
						class="{field} mt-1.5"
					/>
				</div>
				<div>
					<label for="inv-category" class={label}>Category</label>
					<select
						id="inv-category"
						bind:value={filters.category}
						onchange={filtersChanged}
						class="{field} mt-1.5"
					>
						<option value="all">All categories</option>
						{#each categories as category (category)}
							<option value={category}>{categoryName(category)}</option>
						{/each}
					</select>
				</div>
				<fieldset>
					<legend class={label}>Stock</legend>
					<div class="mt-1.5 grid grid-cols-4 gap-1.5">
						{#each stockOptions as option (option.value)}
							<button
								type="button"
								aria-pressed={filters.stock === option.value}
								class="min-h-12 rounded-[var(--radius-md)] border text-[0.95rem] font-semibold whitespace-nowrap sm:min-h-11 {filters.stock ===
								option.value
									? 'border-brand-dark bg-brand-dark text-white'
									: 'border-brand-mid bg-white text-brand-dark hover:border-brand-dark'}"
								onclick={() => {
									filters.stock = option.value;
									filtersChanged();
								}}>{option.text}</button
							>
						{/each}
					</div>
				</fieldset>
			</search>
		{/if}

		<div class="mb-2 flex min-h-11 items-center justify-between gap-3">
			<p class="text-sm text-brand-mid-text" role="status">
				{filtered.length}
				{filtered.length === 1 ? 'product' : 'products'}
			</p>
			{#if filtering}
				<button
					type="button"
					class="min-h-11 text-sm font-semibold text-brand-dark underline underline-offset-2 hover:text-brand-red"
					onclick={clearFilters}>Clear filters</button
				>
			{/if}
		</div>

		{#if filtered.length === 0}
			<div class="{panel} text-center">
				{#if filtering}
					<p class="text-brand-dark">No products match those filters.</p>
					<button type="button" class="{outlineButton} mt-4" onclick={clearFilters}
						>Clear filters</button
					>
				{:else}
					<p class="text-brand-dark">No products yet. Use "Add product" to list your first one.</p>
				{/if}
			</div>
		{/if}

		{#each groups as group (group.title)}
			{#if group.rows.length}
				{#if group.title}
					<h2 class="mt-4 mb-2 text-lg font-bold text-brand-dark first-of-type:mt-0">
						{group.title}
					</h2>
				{/if}
				<div class="@container">
					<ul
						class="divide-y divide-brand-light rounded-[var(--radius-xl)] border border-brand-light bg-white"
					>
						{#each group.rows as p (p.id)}
							{@render row(p)}
						{/each}
					</ul>
				</div>
			{/if}
		{/each}

		{#if filtered.length > limit}
			<button type="button" class="{outlineButton} mt-4 w-full" onclick={() => (limit += STEP)}
				>Show more ({filtered.length - limit} left)</button
			>
		{/if}
	{/if}
</div>
