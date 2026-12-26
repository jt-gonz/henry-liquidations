<!-- Shop Page: top filter bar (search + category pills + sort) over the product grid -->
<script module>
	/**
	 * Lists left behind when a shopper opens a product, so Back returns to the
	 * same spot. Kept in memory only: a reload should show current stock.
	 * @type {Map<string, any>}
	 */
	const leftLists = new Map();
</script>

<script>
	import { tick } from 'svelte';
	import { jsonLd } from '$lib/utils/jsonLd.js';
	import { goto } from '$app/navigation';
	import ProductCard from '$lib/components/ProductCard.svelte';
	import CategoryIcon from '$lib/components/CategoryIcon.svelte';
	import Chip from '$lib/components/ui/Chip.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { APPLIANCE_SHELVES, BUILT_IN_SHELVES, WASHER_DRYER_SLUG } from '$lib/constants/shop.js';
	import { inStoreNotice } from '$lib/constants/inStoreAppliances.js';
	import { hasRoomPhoto, listingFacts } from '$lib/utils/listingFacts.js';
	import { cardCondition } from '$lib/constants/condition.js';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';
	import { DEFAULT_OG_IMAGE } from '$lib/constants/seo.js';
	import { debounce } from '$lib/utils/debounce.js';
	import { page } from '$app/stores';
	import { hiddenProductIds } from '$lib/stores/adminUndo.js';

	let { data } = $props();
	let ogImage = $derived($page.url.origin + DEFAULT_OG_IMAGE);

	/** @type {{ id: string, value: string, label: string, slug: string, sort_order: number, is_active: boolean }[]} */
	let categories = $derived(/** @type {any} */ (data).categories ?? []);
	let pageTitle = $derived(
		/** @type {any} */ (data).pageTitle ?? "Shop Collection | Henry's Liquidation Store"
	);
	let pageDescription = $derived(
		/** @type {any} */ (data).pageDescription ??
			'Browse our full collection of liquidation furniture and appliances.'
	);
	let canonicalUrl = $derived(/** @type {any} */ (data).canonicalUrl ?? '');

	// Seeded directly from `data` (not an empty/default value filled in later
	// by the $effect below) so the first server-rendered HTML — what a
	// crawler that doesn't execute JS sees — already shows the real product
	// grid, category label, and breadcrumb instead of a blank "Shop
	// Collection" shell. $state initial values run during SSR; $effect does
	// not, which is exactly the gap this seeding closes.
	/** @type {(import('$lib/types/database.js').ProductRow & { categoryLabel?: string, available_quantity?: number | null, product_sets?: { slug: string, name: string, member_count: number } | null })[]} */
	let products = $state(data.products ?? []);
	// Products an admin just deleted from this page (see AdminProductControls)
	// disappear at once; Undo brings them back.
	let visibleProducts = $derived(
		$hiddenProductIds.size ? products.filter((p) => !$hiddenProductIds.has(p.id)) : products
	);
	let total = $state(/** @type {any} */ (data).total ?? 0);
	let hasMore = $state(data.hasMore ?? false);
	/** @type {string | null} */
	let nextCursor = $state(data.nextCursor ?? null);
	let loading = $state(false);

	// ── Filters ─────────────────────────────────────────────
	let selectedCategory = $state(data.filters?.category ?? '');
	let categorySlug = $state(/** @type {any} */ (data).categorySlug ?? '');
	let minPrice = $state(data.filters?.minPrice ?? '');
	let maxPrice = $state(data.filters?.maxPrice ?? '');
	let inStock = $state(data.filters?.inStock ?? 'true');
	let searchQuery = $state(data.filters?.search ?? '');
	let washerDryer = $state(data.filters?.washerDryer ?? false);
	let shelf = $state(data.filters?.shelf ?? '');
	let sortBy = $state(data.filters?.sort ?? 'newest');
	let moreFiltersOpen = $state(false);

	// Phones: the filter bar slides away while scrolling down the grid and
	// comes back on any scroll up, so it doesn't permanently cover a third
	// of the screen. Larger screens keep it pinned (see the bar's classes).
	let filterBarHidden = $state(false);
	$effect(() => {
		let lastY = window.scrollY;
		const onScroll = () => {
			const y = window.scrollY;
			if (Math.abs(y - lastY) < 8) return;
			filterBarHidden = y > lastY && y > 300 && !moreFiltersOpen;
			lastY = y;
		};
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	let currentCategoryLabel = $derived.by(() => {
		if (washerDryer) return 'Washers & Dryers';
		const shelfLabel = APPLIANCE_SHELVES.find((s) => s.slug === shelf)?.label;
		return shelfLabel ?? categories.find((c) => c.value === selectedCategory)?.label ?? 'Shop all';
	});

	let breadcrumbJsonLd = $derived.by(() =>
		jsonLd({
			'@context': 'https://schema.org',
			'@type': 'BreadcrumbList',
			itemListElement: [
				{
					'@type': 'ListItem',
					position: 1,
					name: 'Shop',
					item: canonicalUrl ? new URL('/shop', canonicalUrl).href : undefined
				},
				...(currentCategoryLabel !== 'Shop all'
					? [
							{
								'@type': 'ListItem',
								position: 2,
								name: currentCategoryLabel,
								item: canonicalUrl || undefined
							}
						]
					: [])
			]
		})
	);

	// `products` is seeded from `data` above, so this is already correct on
	// the very first server-rendered response — capped to the current page
	// in hand (crawlers don't need the full category replayed via scroll).
	let itemListJsonLd = $derived.by(() =>
		jsonLd({
			'@context': 'https://schema.org',
			'@type': 'ItemList',
			itemListElement: products.slice(0, 24).map((p, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				url: canonicalUrl ? new URL(`/product/${p.slug}`, canonicalUrl).href : undefined
			}))
		})
	);

	/** Debounced apply for free-typing inputs (search, price) so we don't navigate on every keystroke. */
	const applyFiltersDebounced = debounce(() => applyFilters(), 400);

	// Initialize and sync when server data changes
	$effect(() => {
		products = data.products;
		total = /** @type {any} */ (data).total ?? 0;
		hasMore = data.hasMore;
		nextCursor = data.nextCursor;

		// Sync filters on navigation (e.g. back button)
		selectedCategory = data.filters?.category ?? '';
		categorySlug = /** @type {any} */ (data).categorySlug ?? '';
		minPrice = data.filters?.minPrice ?? '';
		maxPrice = data.filters?.maxPrice ?? '';
		inStock = data.filters?.inStock ?? 'true';
		searchQuery = data.filters?.search ?? '';
		washerDryer = data.filters?.washerDryer ?? false;
		shelf = data.filters?.shelf ?? '';
		sortBy = data.filters?.sort ?? 'newest';
	});

	/** @type {import('./$types').Snapshot<string>} */
	export const snapshot = {
		capture() {
			const key = crypto.randomUUID();
			leftLists.set(key, { products, total, hasMore, nextCursor, scrollY: window.scrollY });
			return key;
		},
		async restore(key) {
			const left = leftLists.get(key);
			leftLists.delete(key);
			// Nothing extra was loaded: the page is already as it was.
			if (!left || left.products.length <= products.length) return;
			({ products, total, hasMore, nextCursor } = left);
			await tick();
			window.scrollTo(0, left.scrollY);
		}
	};

	/** @type {HTMLDivElement | undefined} */
	let sentinel = $state();

	// Intersection Observer for infinite scroll
	$effect(() => {
		if (!sentinel) return;

		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0].isIntersecting && hasMore && !loading) {
					loadMore();
				}
			},
			{ rootMargin: '200px' }
		);

		observer.observe(sentinel);

		return () => observer.disconnect();
	});

	/** Secondary filter params (price/search/sort/inStock) — category lives in the path, not here. */
	function buildOtherParams() {
		const params = new URLSearchParams();

		if (minPrice) params.set('minPrice', minPrice);
		if (maxPrice) params.set('maxPrice', maxPrice);

		// Always include inStock, even when empty — an *absent* param and an
		// *empty* param mean different things server-side (absent defaults
		// back to "true"), so omitting it here would silently undo "Include
		// sold items".
		params.set('inStock', inStock);
		if (searchQuery) params.set('search', searchQuery);
		if (sortBy && sortBy !== 'newest') params.set('sort', sortBy);
		return params;
	}

	/** Builds a /shop or /shop/{slug} URL (real, crawlable path) with the current secondary filters layered on as query params. @param {string} slug */
	function categoryHref(slug) {
		const qs = buildOtherParams().toString();
		return `/shop${slug ? '/' + slug : ''}${qs ? '?' + qs : ''}`;
	}

	// All filters apply instantly — no separate "Apply" step. Uses client-side
	// navigation (not a hard reload) so it stays smooth even when several
	// filters change in quick succession.
	function applyFilters() {
		goto(categoryHref(categorySlug), { keepFocus: true, noScroll: true });
	}

	function handleAvailabilityChange() {
		inStock = inStock === 'true' ? '' : 'true';
		applyFilters();
	}

	function handleSortChange() {
		applyFilters();
	}

	function clearSearch() {
		searchQuery = '';
		applyFilters();
	}

	function clearFilters() {
		minPrice = '';
		maxPrice = '';
		inStock = 'true';
		searchQuery = '';
		moreFiltersOpen = false;
		goto(categoryHref(categorySlug), { keepFocus: true });
	}

	async function loadMore() {
		if (loading || !hasMore || !nextCursor) return;
		loading = true;

		try {
			// /api/products is an internal JSON endpoint (never crawled), so it
			// stays query-param-based — category goes by value, not slug.
			const params = buildOtherParams();
			if (washerDryer) {
				params.set('washerDryer', 'true');
			} else if (shelf) {
				params.set('shelf', shelf);
			} else if (selectedCategory) {
				params.set('category', selectedCategory);
			}
			params.set('cursor', nextCursor);
			params.set('limit', '12');

			const res = await fetch(`/api/products?${params.toString()}`);
			const json = await res.json();

			if (json.products.length > 0) {
				products = [...products, ...json.products];
				nextCursor = json.nextCursor;
				hasMore = json.hasMore;
			} else {
				hasMore = false;
			}
		} catch (e) {
			console.error('Failed to load more products:', e);
		} finally {
			loading = false;
		}
	}

	let hasActiveFilters = $derived(
		selectedCategory !== '' ||
			minPrice !== '' ||
			maxPrice !== '' ||
			inStock !== 'true' ||
			searchQuery !== '' ||
			shelf !== '' ||
			washerDryer
	);

	/** Whether anything besides the search term is limiting the results. */
	let narrowed = $derived(
		Boolean(
			data.filters?.category ||
			data.filters?.washerDryer ||
			data.filters?.shelf ||
			data.filters?.minPrice ||
			data.filters?.maxPrice
		)
	);

	/** With no fridge or stove listed, a search for one sends the shopper to the store. */
	let notice = $derived(inStoreNotice(data.filters?.search || data.filters?.shelf, products));

	/** Only the filters tucked inside the "More filters" popover. */
	let moreFiltersActiveCount = $derived(
		(minPrice !== '' || maxPrice !== '' ? 1 : 0) + (inStock !== 'true' ? 1 : 0)
	);

	/** Removable chips summarizing the currently active filters. */
	let activeFilterChips = $derived.by(() => {
		/** @type {{ key: string, label: string, remove: () => void }[]} */
		const chips = [];

		if (searchQuery) {
			chips.push({
				key: 'search',
				label: `"${searchQuery}"`,
				remove: () => {
					searchQuery = '';
					applyFilters();
				}
			});
		}

		if (minPrice || maxPrice) {
			const label =
				minPrice && maxPrice
					? `$${minPrice} – $${maxPrice}`
					: minPrice
						? `$${minPrice}+`
						: `Under $${maxPrice}`;
			chips.push({
				key: 'price',
				label,
				remove: () => {
					minPrice = '';
					maxPrice = '';
					applyFilters();
				}
			});
		}

		if (inStock === '') {
			chips.push({
				key: 'inStock',
				label: 'Including sold',
				remove: () => {
					inStock = 'true';
					applyFilters();
				}
			});
		}

		return chips;
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && moreFiltersOpen) moreFiltersOpen = false;
	}}
/>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	{#if canonicalUrl}
		<link rel="canonical" href={canonicalUrl} />
	{/if}
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:type" content="website" />
	<meta property="og:image" content={ogImage} />
	{#if canonicalUrl}
		<meta property="og:url" content={canonicalUrl} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:image" content={ogImage} />
	{@html `<script type="application/ld+json">${breadcrumbJsonLd}</script>`}
	{#if products.length > 0}
		{@html `<script type="application/ld+json">${itemListJsonLd}</script>`}
	{/if}
</svelte:head>

<div class="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-10 lg:px-8">
	<div>
		{#if currentCategoryLabel !== 'Shop all'}
			<nav aria-label="Breadcrumb" class="mb-3">
				<ol role="list" class="flex items-center gap-2 text-sm">
					<li>
						<a href="/shop" class="font-medium text-brand-mid-text hover:text-brand-dark">Shop</a>
					</li>
					<li class="text-brand-light" aria-hidden="true">/</li>
					<li>
						<span class="font-medium text-brand-dark" aria-current="page"
							>{currentCategoryLabel}</span
						>
					</li>
				</ol>
			</nav>
		{/if}
		<h1 class="text-3xl font-extrabold break-words sm:text-5xl">
			{data.filters?.search && currentCategoryLabel === 'Shop all'
				? `Results for “${data.filters.search}”`
				: (data.heading ?? currentCategoryLabel)}
		</h1>
		{#if total > 0}
			<p class="mt-2 text-brand-mid-text sm:text-lg">
				{total}
				{total === 1 ? 'listing' : 'listings'}{washerDryer
					? '. Used, and fixed and inspected before sale.'
					: shelf || selectedCategory === 'APPLIANCES'
						? '. Used and scratch and dent. Each listing says which.'
						: ''}
			</p>
		{/if}
	</div>

	<!-- ── Top filter bar: search + category pill rail + sort ───────────── -->
	<div
		class="sticky top-15 z-30 -mx-4 mt-3 space-y-3 bg-white px-4 py-3 transition-transform duration-200 sm:top-18 sm:-mx-6 sm:mt-6 sm:translate-y-0 sm:px-6 lg:-mx-8 lg:px-8 {filterBarHidden
			? 'max-sm:-translate-y-full'
			: ''}"
	>
		<!-- One row at every width (search, filters, sort) to keep the bar short on phones. -->
		<div class="flex flex-row items-center gap-2 sm:justify-between sm:gap-3">
			<!-- Search -->
			<div class="relative flex-1 sm:max-w-md">
				<svg
					class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-brand-mid-text"
					viewBox="0 0 20 20"
					fill="currentColor"
					aria-hidden="true"
				>
					<path
						fill-rule="evenodd"
						d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
						clip-rule="evenodd"
					/>
				</svg>
				<input
					id="search"
					type="search"
					aria-label="Search products"
					placeholder="Search…"
					bind:value={searchQuery}
					oninput={applyFiltersDebounced}
					class="block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-light bg-white py-2 pr-11 pl-9 text-base text-brand-dark placeholder-brand-mid-text focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none [&::-webkit-search-cancel-button]:appearance-none"
				/>
				{#if searchQuery}
					<button
						type="button"
						onclick={clearSearch}
						aria-label="Clear search"
						class="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-brand-mid-text hover:text-brand-dark"
					>
						<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
							<path
								fill-rule="evenodd"
								d="M5.28 4.22a.75.75 0 00-1.06 1.06L8.94 10l-4.72 4.72a.75.75 0 101.06 1.06L10 11.06l4.72 4.72a.75.75 0 101.06-1.06L11.06 10l4.72-4.72a.75.75 0 00-1.06-1.06L10 8.94 5.28 4.22z"
								clip-rule="evenodd"
							/>
						</svg>
					</button>
				{/if}
			</div>

			<div class="flex shrink-0 items-center gap-2">
				<!-- More filters popover trigger -->
				<div class="relative">
					<Button
						variant="outline"
						size="md"
						onclick={() => (moreFiltersOpen = !moreFiltersOpen)}
						aria-expanded={moreFiltersOpen}
						class="min-h-11 min-w-11 !bg-white max-sm:!px-3"
					>
						<svg
							class="h-4 w-4 text-brand-mid-text"
							viewBox="0 0 20 20"
							fill="currentColor"
							aria-hidden="true"
						>
							<path
								fill-rule="evenodd"
								d="M2.628 1.601C5.028 1.206 7.49 1 10 1s4.973.206 7.372.601a.75.75 0 01.628.74v2.288a2.25 2.25 0 01-.659 1.59l-4.682 4.683a2.25 2.25 0 00-.659 1.59v3.037c0 .684-.31 1.33-.844 1.757l-1.937 1.55A.75.75 0 018 18.25v-5.757a2.25 2.25 0 00-.659-1.591L2.659 6.22A2.25 2.25 0 012 4.629V2.34a.75.75 0 01.628-.74z"
								clip-rule="evenodd"
							/>
						</svg>
						<span class="max-sm:sr-only">More filters</span>
						{#if moreFiltersActiveCount > 0}
							<span class="rounded-full bg-brand-brown px-1.5 py-0.5 text-[10px] text-white"
								>{moreFiltersActiveCount}</span
							>
						{/if}
					</Button>

					{#if moreFiltersOpen}
						<!-- Backdrop closes the popover on outside click -->
						<button
							type="button"
							class="fixed inset-0 z-40 cursor-default"
							aria-label="Close filters"
							onclick={() => (moreFiltersOpen = false)}
						></button>
						<div
							role="group"
							aria-label="More filters"
							class="absolute top-full right-0 z-50 mt-2 w-72 space-y-5 rounded-[var(--radius-lg)] border border-brand-light bg-white p-5 shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:top-auto max-sm:bottom-4 max-sm:mt-0 max-sm:w-auto"
						>
							<div>
								<span class="mb-1.5 block text-sm font-semibold text-brand-dark">Price range</span>
								<div class="flex items-center gap-2">
									<div class="relative flex-1">
										<span
											class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-brand-mid-text"
											>$</span
										>
										<input
											type="number"
											min="0"
											placeholder="Min"
											aria-label="Minimum price"
											bind:value={minPrice}
											oninput={applyFiltersDebounced}
											class="block w-full rounded-[var(--radius-sm)] border border-brand-light bg-white py-2 pr-2 pl-6 text-base text-brand-dark focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none"
										/>
									</div>
									<span class="text-brand-mid-text">–</span>
									<div class="relative flex-1">
										<span
											class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-brand-mid-text"
											>$</span
										>
										<input
											type="number"
											min="0"
											placeholder="Max"
											aria-label="Maximum price"
											bind:value={maxPrice}
											oninput={applyFiltersDebounced}
											class="block w-full rounded-[var(--radius-sm)] border border-brand-light bg-white py-2 pr-2 pl-6 text-base text-brand-dark focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none"
										/>
									</div>
								</div>
							</div>

							<label
								class="flex cursor-pointer items-center gap-2.5 text-sm text-brand-dark select-none"
							>
								<input
									type="checkbox"
									checked={inStock === ''}
									onchange={handleAvailabilityChange}
									class="h-4 w-4 rounded border-brand-light text-brand-brown focus:ring-brand-brown"
								/>
								Include sold items
							</label>

							{#if hasActiveFilters}
								<button
									type="button"
									onclick={clearFilters}
									class="w-full rounded-[var(--radius-sm)] border border-brand-light bg-white py-2 text-sm font-medium text-brand-dark transition-colors hover:bg-brand-bg"
								>
									Clear all filters
								</button>
							{/if}
						</div>
					{/if}
				</div>

				<!-- Sort -->
				<label for="sort-by" class="sr-only">Sort by</label>
				<select
					id="sort-by"
					bind:value={sortBy}
					onchange={handleSortChange}
					class="min-h-11 max-w-32 rounded-[var(--radius-md)] border border-brand-light bg-white px-3 py-2.5 text-sm text-brand-dark focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none sm:max-w-none"
				>
					<option value="newest">Newest</option>
					<option value="price_asc">Lowest price</option>
					<option value="price_desc">Highest price</option>
				</select>
			</div>
		</div>

		<!-- Category pill rail — All first, then Washers & Dryers, our best-seller -->
		<div class="relative -mx-4 sm:-mx-6 lg:-mx-8">
			<div class="flex gap-2 overflow-x-auto px-4 pb-1 sm:px-6 lg:px-8">
				<Chip
					label="All"
					active={!washerDryer && !shelf && !selectedCategory}
					href={categoryHref('')}
				>
					<CategoryIcon category="ALL" class="h-4 w-4 shrink-0" />
				</Chip>
				{#each BUILT_IN_SHELVES as s (s.slug)}
					<Chip
						label={s.label}
						active={s.slug === (washerDryer ? WASHER_DRYER_SLUG : shelf)}
						href={categoryHref(s.slug)}
					>
						<CategoryIcon category={s.slug} class="h-4 w-4 shrink-0" />
					</Chip>
				{/each}
				{#each categories as cat (cat.id)}
					<Chip
						label={cat.label}
						active={!washerDryer && selectedCategory === cat.value}
						href={categoryHref(cat.slug)}
					>
						<CategoryIcon category={cat.value} class="h-4 w-4 shrink-0" />
					</Chip>
				{/each}
			</div>
			<!-- Edge fades hint that the rail scrolls further in each direction.
			     Widths match the row's own px-4/sm:px-6/lg:px-8 padding exactly,
			     so the fade only covers the gutter and never bleeds into (and
			     visually clips) the first/last chip. -->
			<div
				class="pointer-events-none absolute top-0 left-0 h-full w-4 bg-gradient-to-r from-white to-transparent sm:w-6 lg:w-8"
				aria-hidden="true"
			></div>
			<div
				class="pointer-events-none absolute top-0 right-0 h-full w-4 bg-gradient-to-l from-white to-transparent sm:w-6 lg:w-8"
				aria-hidden="true"
			></div>
		</div>
	</div>

	<!-- Active filters, one tap to remove. The category shows in the rail above. -->
	{#if activeFilterChips.length > 0}
		<div class="mt-4 flex flex-wrap items-center gap-2">
			<span class="text-sm font-semibold text-brand-mid-text">Showing</span>
			{#each activeFilterChips as chip (chip.key)}
				<Chip label={chip.label} removable onRemove={chip.remove} />
			{/each}
			<button
				type="button"
				onclick={clearFilters}
				class="min-h-11 px-2 text-sm font-semibold text-brand-dark underline underline-offset-2 hover:text-brand-red"
			>
				Clear all
			</button>
		</div>
	{/if}

	<!-- ── Product Grid ───────────────────────────────────────────────── -->
	<div class="mt-6">
		{#if products.length === 0}
			<div class="flex flex-col items-center gap-5 py-10 text-center sm:py-16">
				{#if data.filters?.search || notice}
					<div class="max-w-md space-y-2">
						{#if notice}
							<h2 class="text-lg font-semibold text-brand-dark">
								{notice.heading}
							</h2>
							<p class="text-brand-mid-text">{notice.body}</p>
						{:else}
							<h2 class="text-lg font-semibold break-words text-brand-dark">
								Nothing online matches "{data.filters.search}"{narrowed
									? ' with these filters'
									: ''}.
							</h2>
							<p class="text-brand-mid-text">Call the store to ask what is in the showroom.</p>
						{/if}
					</div>
					<Button href="tel:{STORE_PHONE_TEL}" size="lg" class="min-h-11">
						Call {STORE_PHONE_DISPLAY}
					</Button>
				{:else}
					<p class="text-brand-mid-text">No products match your criteria.</p>
				{/if}
				{#if hasActiveFilters}
					<Button variant="outline" class="min-h-11" onclick={clearFilters}
						>Clear all filters</Button
					>
				{/if}
				<div class="flex flex-wrap justify-center gap-2">
					<span class="w-full text-sm font-semibold text-brand-mid-text">
						Or browse a category
					</span>
					<!-- Plain paths: carrying the search along would land on another empty page. -->
					{#each BUILT_IN_SHELVES as s (s.slug)}
						<Chip label={s.label} href="/shop/{s.slug}">
							<CategoryIcon category={s.slug} class="h-4 w-4 shrink-0" />
						</Chip>
					{/each}
					{#each categories as cat (cat.id)}
						<Chip label={cat.label} href="/shop/{cat.slug}">
							<CategoryIcon category={cat.value} class="h-4 w-4 shrink-0" />
						</Chip>
					{/each}
				</div>
			</div>
		{:else}
			{#if notice}
				<div
					class="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] bg-brand-bg p-5 sm:flex-row sm:items-center sm:justify-between"
				>
					<div>
						<h2 class="font-semibold text-brand-dark">{notice.heading}</h2>
						<p class="text-sm text-brand-mid-text">{notice.body}</p>
					</div>
					<Button href="tel:{STORE_PHONE_TEL}" class="min-h-11 shrink-0">
						Call {STORE_PHONE_DISPLAY}
					</Button>
				</div>
			{/if}
			<div
				class="grid grid-flow-dense grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4"
			>
				{#each visibleProducts as product, i (product.id)}
					<ProductCard
						wide={hasRoomPhoto(product)}
						piece={!!product.product_sets && product.is_primary_listing === false}
						id={product.id}
						name={product.name}
						slug={product.slug}
						price={Number(product.price)}
						compare_at_price={product.compare_at_price != null
							? Number(product.compare_at_price)
							: null}
						image_url={product.image_url}
						category={product.categoryLabel || product.category}
						in_stock={product.in_stock}
						available_quantity={product.available_quantity}
						created_at={product.created_at}
						colors={product.colors}
						priority={i < 4}
						condition={cardCondition(product)}
						facts={listingFacts(product)}
						productSet={product.product_sets}
						stock_quantity={product.stock_quantity}
						bundle_component_ids={product.bundle_component_ids}
						isAdmin={!!$page.data?.isAdmin}
					/>
				{/each}
			</div>

			<!-- Infinite scroll sentinel -->
			{#if hasMore}
				<div bind:this={sentinel} class="flex justify-center py-8">
					{#if loading}
						<p class="text-sm text-brand-mid-text">Loading more products...</p>
					{/if}
				</div>
			{:else if products.length > 0}
				<p class="py-8 text-center text-sm text-brand-mid-text">
					You've seen all {products.length} products.
				</p>
			{/if}
		{/if}
	</div>
</div>
