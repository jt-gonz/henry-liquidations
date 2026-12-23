<script>
	import { jsonLd } from '#lib/utils/jsonLd.js';
	import { formatDescriptionHtml } from '#lib/utils/description.js';
	import { conditionForCategory } from '#lib/constants/condition.js';
	import { imageUrl, imageSrcset } from '#lib/utils/image.js';
	import { addToCart } from '#lib/stores/cart.js';
	import { getColorName } from '#lib/constants/colors.js';
	import { track } from '@vercel/analytics';
	import { goto } from '$app/navigation';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '#lib/constants/delivery.js';
	import { EXCHANGE_ONLY_LABEL } from '#lib/constants/policy.js';
	import FulfilmentInfo from '#lib/components/product/FulfilmentInfo.svelte';
	import StickyBuyBar from '#lib/components/product/StickyBuyBar.svelte';
	import { page } from '$app/state';
	import AdminProductControls from '#lib/components/admin/AdminProductControls.svelte';
	import { hiddenProductIds } from '#lib/stores/adminUndo.js';

	/** @type {{ data: { members: any[], selectedId: string, set: any, categoryLabel: string, canonicalUrl: string } }} */
	let { data } = $props();
	// Stock an admin just changed with AdminProductControls, by product id,
	// applied on top of the loaded data until the next navigation.
	/** @type {Record<string, { stock_quantity: number | null, in_stock: boolean }>} */
	let adminStock = $state({});
	$effect(() => {
		data.members;
		adminStock = {};
	});

	let members = $derived.by(() => {
		const visible = data.members.filter((m) => !$hiddenProductIds.has(m.id));
		// Every member deleted: keep rendering the old data while the effect
		// below leaves for the shop, rather than rendering nothing.
		if (visible.length === 0) return data.members;
		const pieces = visible.map((m) =>
			adminStock[m.id]
				? {
						...m,
						...adminStock[m.id],
						available_quantity: adminStock[m.id].stock_quantity ?? m.available_quantity
					}
				: m
		);
		// A bundle's stock is the lowest of its pieces': recompute it when
		// every piece is on this page, so a piece's +/- shows on bundles too.
		const byId = new Map(pieces.map((m) => [m.id, m]));
		return pieces.map((m) => {
			if (!m.bundle_component_ids?.length) return m;
			const parts = m.bundle_component_ids.map((/** @type {string} */ id) => byId.get(id));
			if (parts.some((/** @type {any} */ c) => !c || c.stock_quantity == null)) return m;
			const min = Math.min(...parts.map((/** @type {any} */ c) => c.stock_quantity));
			return { ...m, available_quantity: min, in_stock: min > 0 };
		});
	});
	let isAdmin = $derived(!!page.data?.isAdmin);
	$effect(() => {
		if (isAdmin && data.members.every((m) => $hiddenProductIds.has(m.id))) {
			goto('/shop');
		}
	});
	let categoryLabel = $derived(data.categoryLabel);
	let canonicalUrl = $derived(data.canonicalUrl ?? '');
	// Which piece + color was just added; a different choice can be added again.
	let addedKey = $state(/** @type {string | null} */ (null));
	/** @type {HTMLDivElement | undefined} */
	let buyEl = $state();

	// Which member is currently shown/purchasable. Re-syncs only when
	// `data` itself changes (a real navigation to a different product),
	// never from our own in-page selector clicks below — those update
	// the URL via replaceState, which doesn't re-run load().
	let selectedId = $state(data.selectedId);
	$effect(() => {
		selectedId = data.selectedId;
		addedKey = null;
	});
	let product = $derived(members.find((m) => m.id === selectedId) ?? members[0]);
	// If the selected piece was just deleted by an admin, show another one.
	$effect(() => {
		if (product && product.id !== selectedId) selectMember(product.id);
	});

	// Piece/bundle selector — only meaningful when this is a set.
	/** @type {Record<string, number>} */
	const PIECE_ORDER = { K: 1, Q: 2, D: 3, M: 4, C: 5, N: 6 };
	/** @param {any} m */
	function sortRank(m) {
		if (m.bundle_component_ids?.length) return -m.bundle_component_ids.length;
		return PIECE_ORDER[m.piece_type] ?? 99;
	}
	let sortedMembers = $derived([...members].sort((a, b) => sortRank(a) - sortRank(b)));

	// The set's name minus its trailing "... Set" category word (e.g.
	// "White Bedroom Set" -> "White") — individual piece names that
	// start with this finish word get it trimmed in the selector list,
	// since the set's own heading already establishes it. Bundle names
	// ("King Bed Frame - Dresser - Mirror") never start with it, so
	// they're shown in full either way.
	let finishPrefix = $derived(
		data.set
			? data.set.name.replace(/\s*(Bedroom|Appliance|Accessories|Occasional)\s*Set.*/i, '').trim()
			: ''
	);
	/** @param {any} m */
	function pieceLabel(m) {
		if (finishPrefix && m.name.toLowerCase().startsWith(finishPrefix.toLowerCase())) {
			const rest = m.name.slice(finishPrefix.length).trim();
			return rest || m.name;
		}
		return m.name;
	}
	/** @param {any} m */
	function bundleSavings(m) {
		if (!m.bundle_component_ids?.length) return null;
		const componentTotal = m.bundle_component_ids.reduce(
			(/** @type {number} */ sum, /** @type {string} */ id) => {
				const c = members.find((x) => x.id === id);
				return sum + (c ? Number(c.price) : 0);
			},
			0
		);
		const savings = componentTotal - Number(m.price);
		return savings > 0.01 ? savings : null;
	}

	/** @param {string} id */
	function selectMember(id) {
		if (id === selectedId) return;
		selectedId = id;
		addedKey = null;
		const m = members.find((x) => x.id === id);
		if (!m) return;
		const url = new URL(window.location.href);
		url.searchParams.set('item', m.slug);
		goto(url, { shallow: true, replace: true });
	}

	let productCondition = $derived(conditionForCategory(product.category));

	let onSale = $derived(!!product.compare_at_price && product.compare_at_price > product.price);
	let discountPercent = $derived(
		onSale ? Math.round((1 - product.price / (product.compare_at_price ?? product.price)) * 100) : 0
	);

	let pageTitle = $derived(`${product.name} | Henry's Liquidation Store`);
	let pageDescription = $derived(
		(product.description || `Shop ${product.name} at liquidation prices.`)
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, 160)
	);
	let ogImage = $derived(product.image_url?.[0] ?? '');

	let productJsonLd = $derived(
		jsonLd({
			'@context': 'https://schema.org',
			'@type': 'Product',
			name: product.name,
			description: pageDescription,
			image: product.image_url ?? [],
			category: categoryLabel,
			sku: product.id,
			brand: { '@type': 'Brand', name: "Henry's Liquidation Store" },
			offers: {
				'@type': 'Offer',
				priceCurrency: 'USD',
				price: Number(product.price).toFixed(2),
				availability: product.in_stock
					? 'https://schema.org/InStock'
					: 'https://schema.org/OutOfStock',
				// Owner rule: appliances are used, furniture is new. Derived from
				// category; omitted (undefined) when the category is unrecognised.
				itemCondition: productCondition?.schema,
				url: canonicalUrl || undefined
			}
		})
	);

	let breadcrumbJsonLd = $derived(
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
				{ '@type': 'ListItem', position: 2, name: product.name, item: canonicalUrl || undefined }
			]
		})
	);

	// Track product view on page load
	$effect(() => {
		if (product?.id) {
			track('product_view', {
				product_id: product.id,
				product_name: product.name,
				product_price: Number(product.price),
				category: categoryLabel,
				in_stock: product.in_stock
			});
		}
	});

	// Image gallery state
	let images = $derived(product.image_url || []);
	let currentImageIndex = $state(0);
	let currentImage = $derived(images[currentImageIndex] || '');

	// Switching pieces should start back at that piece's own lead photo.
	$effect(() => {
		product;
		currentImageIndex = 0;
	});

	// Track which image indices failed to load so we can show a placeholder.
	let failedImages = $state(/** @type {Set<number>} */ (new Set()));
	/** @param {number} index */
	function markImageFailed(index) {
		failedImages = new Set(failedImages).add(index);
	}
	let mainImageFailed = $derived(failedImages.has(currentImageIndex));

	// Colors - initialize as null, then set in effect
	let selectedColor = $state(/** @type {string | null} */ (null));

	// Update selectedColor when product changes
	$effect(() => {
		selectedColor = product.colors?.[0] ?? null;
	});

	let cartKey = $derived(`${product.id}:${selectedColor}`);
	let added = $derived(addedKey === cartKey);

	// Lightbox (native <dialog>, opened with showModal()).
	let showLightbox = $state(false);
	/** @type {HTMLDialogElement | undefined} */
	let lightboxEl = $state();

	function openLightbox() {
		if (images.length === 0 || mainImageFailed) return;
		showLightbox = true;
		lightboxEl?.showModal();
	}

	function closeLightbox() {
		lightboxEl?.close();
	}

	// Swipe left/right to change photos (gallery and lightbox).
	let touchStartX = 0;
	let touchStartY = 0;
	/** @param {TouchEvent} e */
	function handleTouchStart(e) {
		touchStartX = e.changedTouches[0].clientX;
		touchStartY = e.changedTouches[0].clientY;
	}
	/** @param {TouchEvent} e */
	function handleTouchEnd(e) {
		const dx = e.changedTouches[0].clientX - touchStartX;
		const dy = e.changedTouches[0].clientY - touchStartY;
		// Mostly-horizontal swipes of 40px+ only, so vertical page scrolling still works.
		if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
		if (dx < 0) nextImage();
		else prevImage();
	}

	function nextImage() {
		if (images.length > 1) {
			currentImageIndex = (currentImageIndex + 1) % images.length;
		}
	}

	function prevImage() {
		if (images.length > 1) {
			currentImageIndex = (currentImageIndex - 1 + images.length) % images.length;
		}
	}

	/**
	 * @param {number} index
	 */
	function selectImage(index) {
		currentImageIndex = index;
	}

	function handleAddToCart() {
		// The button stays focusable after adding, so ignore repeat taps.
		if (added) return;
		addToCart({
			id: product.id,
			name: product.name,
			price: Number(product.price),
			image_url: currentImage,
			slug: product.slug,
			color: selectedColor ?? undefined
		});

		// Track add to cart event
		track('add_to_cart', {
			product_id: product.id,
			product_name: product.name,
			product_price: Number(product.price),
			category: categoryLabel,
			color: selectedColor ?? 'none'
		});

		addedKey = cartKey;
	}

	/** @type {Record<string, string>} */
	const unitLabels = { in: '"', cm: ' cm', ft: ' ft' };
</script>

<!-- Product Detail Page — also serves as a set's grouped page when
     data.members has more than one entry (see +page.server.js) -->

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:type" content="product" />
	{#if ogImage}
		<meta property="og:image" content={ogImage} />
	{/if}
	{#if canonicalUrl}
		<meta property="og:url" content={canonicalUrl} />
		<link rel="canonical" href={canonicalUrl} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	{#if ogImage}
		<meta name="twitter:image" content={ogImage} />
	{/if}
	{@html `<script type="application/ld+json">${productJsonLd}</script>`}
	{@html `<script type="application/ld+json">${breadcrumbJsonLd}</script>`}
</svelte:head>

<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
	<nav aria-label="Breadcrumb" class="mb-4 sm:mb-8">
		<ol role="list" class="flex items-center space-x-2">
			<li>
				<a href="/shop" class="text-sm font-medium text-brand-mid-text hover:text-brand-dark"
					>Shop</a
				>
			</li>
			<li>
				<svg
					class="h-5 w-5 flex-shrink-0 text-brand-light"
					fill="currentColor"
					viewBox="0 0 20 20"
					aria-hidden="true"
				>
					<path d="M5.555 17.776l8-16 .894.448-8 16-.894-.448z"></path>
				</svg>
			</li>
			<li>
				<span class="text-sm font-medium text-brand-dark" aria-current="page">{product.name}</span>
			</li>
		</ol>
	</nav>

	<div class="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
		<!-- Product Image Gallery -->
		<div class="flex flex-col gap-4">
			<!-- Main Image. The image itself is the zoom button; the arrows are
			     siblings (not nested inside it) so each control is its own
			     button. Arrows are always shown on touch-size screens, where
			     there is no hover; swipe also changes photos there. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="group relative aspect-square w-full overflow-hidden rounded-[var(--radius-xl)] border border-brand-light bg-brand-bg shadow-card"
				ontouchstart={handleTouchStart}
				ontouchend={handleTouchEnd}
			>
				<button
					type="button"
					class="block h-full w-full cursor-zoom-in"
					onclick={openLightbox}
					aria-label="View full size image{images.length > 1
						? ` (${currentImageIndex + 1} of ${images.length})`
						: ''}"
				>
					{#if images.length > 0 && !mainImageFailed}
						<img
							src={imageUrl(currentImage, 1080)}
							srcset={imageSrcset(currentImage, 1600)}
							sizes="(min-width: 1280px) 608px, (min-width: 1024px) 50vw, 100vw"
							alt={product.name}
							class="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
							loading="eager"
							fetchpriority="high"
							onerror={() => markImageFailed(currentImageIndex)}
						/>
					{:else}
						<span
							class="flex h-full w-full flex-col items-center justify-center gap-2 text-brand-mid-text"
						>
							<svg
								class="h-12 w-12"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								stroke-width="1.5"
								aria-hidden="true"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M21 8.25V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V8.25A2.25 2.25 0 015.25 6h13.5A2.25 2.25 0 0121 8.25z"
								></path>
							</svg>
							<span class="text-sm font-medium">No Image Available</span>
						</span>
					{/if}

					<span
						class="absolute right-4 bottom-4 rounded-full bg-white/90 p-2 text-brand-dark opacity-70 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100"
						aria-hidden="true"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="1.5"
							stroke="currentColor"
							class="h-5 w-5"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6"
							></path>
						</svg>
					</span>
				</button>

				<!-- Navigation arrows (only show if multiple images) -->
				{#if images.length > 1}
					<button
						type="button"
						class="absolute top-1/2 left-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brand-dark shadow-md transition-opacity hover:bg-white focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
						onclick={prevImage}
						aria-label="Previous image"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="2"
							stroke="currentColor"
							class="h-5 w-5"
							aria-hidden="true"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5"
							></path>
						</svg>
					</button>
					<button
						type="button"
						class="absolute top-1/2 right-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brand-dark shadow-md transition-opacity hover:bg-white focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
						onclick={nextImage}
						aria-label="Next image"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="2"
							stroke="currentColor"
							class="h-5 w-5"
							aria-hidden="true"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"
							></path>
						</svg>
					</button>
				{/if}
			</div>
			<!-- Thumbnail Gallery -->
			{#if images.length > 1}
				<div class="flex gap-2 overflow-x-auto pb-2">
					{#each images as img, index (img)}
						<button
							type="button"
							class="relative h-20 w-20 flex-shrink-0 overflow-hidden rounded-lg border-2 transition-all {index ===
							currentImageIndex
								? 'border-brand-dark ring-2 ring-brand-dark ring-offset-2'
								: 'border-brand-light hover:border-brand-mid'}"
							onclick={() => selectImage(index)}
							aria-label="View image {index + 1} of {images.length}"
							aria-current={index === currentImageIndex ? 'true' : 'false'}
						>
							{#if failedImages.has(index)}
								<div
									class="flex h-full w-full items-center justify-center bg-brand-bg text-brand-mid-text"
								>
									<svg
										class="h-6 w-6"
										fill="none"
										viewBox="0 0 24 24"
										stroke="currentColor"
										stroke-width="1.5"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M21 8.25V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V8.25A2.25 2.25 0 015.25 6h13.5A2.25 2.25 0 0121 8.25z"
										></path>
									</svg>
								</div>
							{:else}
								<img
									src={imageUrl(img, 192)}
									alt="{product.name} - view {index + 1}"
									class="h-full w-full object-cover"
									loading="lazy"
									onerror={() => markImageFailed(index)}
								/>
							{/if}
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<!-- Product Info -->
		<div class="mt-6 sm:mt-10 lg:mt-0">
			<!-- When this is a set, the heading is the set's own name (e.g.
			     "White Bedroom Set") with the selected piece as a subtitle —
			     the piece selector below is what actually picks the item. -->
			{#if data.set}
				<p class="text-sm font-semibold tracking-wide text-brand-mid-text uppercase">
					{data.set.name}
				</p>
			{/if}
			<h1 class="text-3xl font-bold tracking-tight text-brand-dark sm:text-4xl">{product.name}</h1>
			{#if productCondition}
				<!-- Visible condition, from the same rule as the JSON-LD itemCondition
				     (appliances used, furniture new). -->
				<p class="mt-2 flex items-center gap-2 text-sm text-brand-mid-text">
					<span
						class="rounded-[var(--radius-sm)] bg-brand-light/60 px-2 py-0.5 font-semibold text-brand-dark"
						>{productCondition.label}</span
					>
					{#if productCondition.label === 'Used'}
						<span>This appliance is pre-owned.</span>
					{/if}
				</p>
			{/if}

			{#if isAdmin}
				<AdminProductControls
					class="mt-3"
					{product}
					onupdate={(f) =>
						(adminStock = {
							...adminStock,
							[product.id]: { stock_quantity: f.stock_quantity, in_stock: f.in_stock }
						})}
				/>
			{/if}

			<div class="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2">
				<p class="text-3xl font-medium tracking-tight text-brand-brown">
					${Number(product.price).toFixed(2)}
				</p>
				{#if onSale}
					<p class="text-lg text-brand-mid-text line-through">
						${Number(product.compare_at_price).toFixed(2)}
					</p>
					<span
						class="rounded-md bg-red-600 px-2 py-1 text-xs font-bold tracking-wide text-white uppercase"
					>
						{discountPercent}% Off
					</span>
				{/if}
				<div>
					{#if product.in_stock}
						{@const lowStock =
							product.available_quantity !== null &&
							product.available_quantity !== undefined &&
							product.available_quantity <= 3}
						<span
							class="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium {lowStock
								? 'bg-red-100 text-red-800'
								: 'bg-green-100 text-green-800'}"
						>
							<span class="mr-1.5 h-2 w-2 rounded-full {lowStock ? 'bg-red-600' : 'bg-green-600'}"
							></span>
							{#if lowStock}
								Only {product.available_quantity} left
							{:else if product.available_quantity !== null && product.available_quantity !== undefined}
								{product.available_quantity} in Stock
							{:else}
								In Stock
							{/if}
						</span>
					{:else}
						<span
							class="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-800"
						>
							Sold
						</span>
					{/if}
				</div>
			</div>

			<!-- Piece / bundle selector — only for sets with more than one
			     member. Picking one swaps price/description/stock/images
			     and retargets Add to Cart, no page reload. -->
			{#if sortedMembers.length > 1}
				<div class="mt-6 border-t border-brand-light pt-6">
					<h3 class="text-sm font-bold text-brand-dark">Choose your piece</h3>
					<div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
						{#each sortedMembers as m (m.id)}
							{@const isBundle = !!m.bundle_component_ids?.length}
							{@const savings = bundleSavings(m)}
							{@const isSelected = m.id === product.id}
							<button
								type="button"
								onclick={() => selectMember(m.id)}
								aria-pressed={isSelected}
								class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors {isSelected
									? 'border-brand-brown bg-brand-brown/5'
									: 'border-brand-light hover:border-brand-mid'}"
							>
								<span class="min-w-0">
									<span class="block font-medium text-brand-dark">{pieceLabel(m)}</span>
									{#if !m.in_stock}
										<span class="text-xs text-red-600">Sold out</span>
									{:else if isBundle}
										<span class="text-xs text-brand-mid-text"
											>Bundle{savings ? ` — save $${savings.toFixed(2)}` : ''}</span
										>
									{/if}
								</span>
								<span class="shrink-0 font-semibold text-brand-brown-text"
									>${Number(m.price).toFixed(2)}</span
								>
							</button>
						{/each}
					</div>
				</div>
			{/if}

			<!-- Color Selection -->
			{#if product.colors && product.colors.length > 0}
				<div class="mt-6">
					<div class="flex items-center justify-between">
						<h3 class="text-sm font-bold text-brand-dark">Color</h3>
						{#if selectedColor}
							<span class="text-sm text-brand-mid-text">{getColorName(selectedColor)}</span>
						{/if}
					</div>
					<div class="mt-2 flex items-center space-x-3">
						{#each product.colors as color (color)}
							<button
								class="relative flex cursor-pointer items-center justify-center rounded-full p-0.5 ring-gray-400 focus:outline-none {selectedColor ===
								color
									? 'ring-2 ring-offset-1'
									: ''}"
								aria-label="Select color {getColorName(color)}"
								style="--tw-ring-color: {color === '#ffffff' ? '#e5e7eb' : color}"
								onclick={() => (selectedColor = color)}
							>
								<span
									aria-hidden="true"
									class="border-opacity-10 h-8 w-8 rounded-full border border-black"
									style="background-color: {color}"
								></span>
							</button>
						{/each}
					</div>
				</div>
			{/if}

			<!-- Add to Cart -->
			<div class="mt-6">
				{#if product.in_stock}
					<div bind:this={buyEl}>
						<button
							type="button"
							onclick={handleAddToCart}
							aria-disabled={added}
							class="flex min-h-12 w-full items-center justify-center rounded-md border border-transparent px-8 py-3 text-base font-medium text-white transition-colors duration-200 focus:ring-2 focus:ring-brand-brown focus:ring-offset-2 focus:ring-offset-brand-bg focus:outline-none sm:max-w-sm {added
								? 'cursor-default bg-green-700'
								: 'bg-brand-brown hover:bg-brand-dark'}"
						>
							{#if added}
								<span class="flex items-center gap-2">
									<svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
										<path
											fill-rule="evenodd"
											d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
											clip-rule="evenodd"
										></path>
									</svg>
									Added to Cart
								</span>
							{:else}
								Add to Cart
							{/if}
						</button>
					</div>
				{:else}
					<p class="font-semibold text-brand-dark">This item has sold.</p>
					<a
						href="/shop"
						class="mt-2 flex min-h-12 w-full items-center justify-center rounded-md bg-brand-brown px-8 py-3 text-base font-medium text-white hover:bg-brand-dark sm:max-w-sm"
						>Browse similar items</a
					>
				{/if}

				<div role="status">
					{#if added}
						<div
							class="mt-3 rounded-[var(--radius-lg)] border border-green-700 bg-green-50 p-4 sm:max-w-sm"
						>
							<p class="font-semibold text-brand-dark">{product.name} is in your cart.</p>
							<a
								href="/cart"
								class="mt-3 flex min-h-11 items-center justify-center rounded-md bg-brand-dark px-4 py-2 text-base font-medium text-white hover:bg-brand-brown"
								>View cart and check out</a
							>
							<a
								href="/shop"
								class="mt-1 flex min-h-11 items-center justify-center text-sm font-semibold text-brand-brown-text underline"
								>Keep shopping</a
							>
						</div>
					{/if}
				</div>

				{#if product.in_stock && EXCHANGE_ONLY_LABEL}
					<p class="mt-3 text-sm text-brand-mid-text">{EXCHANGE_ONLY_LABEL}.</p>
				{/if}
				<a
					href="tel:{STORE_PHONE_TEL}"
					class="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand-brown-text underline"
					>Questions? Call {STORE_PHONE_DISPLAY}</a
				>
			</div>

			{#if product.in_stock}
				<FulfilmentInfo />
			{/if}

			<!-- Description with formatted newlines -->
			<div class="mt-8 space-y-4 border-t border-brand-light pt-6 text-base text-gray-600">
				{#if product.description}
					<div class="leading-relaxed whitespace-pre-line">
						{@html formatDescriptionHtml(product.description)}
					</div>
				{:else}
					<p>No description available.</p>
				{/if}
			</div>

			<!-- Category Tag (below description) -->
			{#if categoryLabel}
				<div class="mt-4">
					<span
						class="inline-flex items-center rounded-full bg-brand-bg px-3 py-1 text-xs font-semibold tracking-wide text-brand-dark uppercase"
					>
						{categoryLabel}
					</span>
				</div>
			{/if}

			<!-- Dimensions -->
			{#if product.dimensions}
				<div class="mt-6 border-t border-brand-light pt-4">
					<h3 class="text-sm font-bold text-brand-dark">Dimensions</h3>
					<ul class="mt-2 space-y-1 text-sm text-gray-600">
						{#if product.dimensions.width}
							<li>Width: {product.dimensions.width}{unitLabels[product.dimensions.unit] ?? '"'}</li>
						{/if}
						{#if product.dimensions.height}
							<li>
								Height: {product.dimensions.height}{unitLabels[product.dimensions.unit] ?? '"'}
							</li>
						{/if}
						{#if product.dimensions.depth}
							<li>Depth: {product.dimensions.depth}{unitLabels[product.dimensions.unit] ?? '"'}</li>
						{/if}
					</ul>
				</div>
			{/if}

			<section aria-labelledby="details-heading" class="mt-12 border-t border-brand-light pt-10">
				<h2 id="details-heading" class="text-sm font-bold text-brand-dark">Additional Details</h2>
				<div class="mt-4 space-y-6">
					<p class="text-sm text-gray-600">
						This item is part of our liquidation inventory. All sales are final. Verified by our
						quality assurance team.
					</p>
				</div>
			</section>
		</div>
	</div>
</div>

{#if product.in_stock}
	<StickyBuyBar
		target={buyEl}
		name={product.name}
		price={Number(product.price)}
		{added}
		hidden={showLightbox}
		onadd={handleAddToCart}
	/>
{/if}

<!-- Native modal dialog: the browser handles Escape, traps focus inside
     while open and returns focus to the image button on close. -->
<dialog
	bind:this={lightboxEl}
	class="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/90"
	aria-label="{product.name} photos"
	onclose={() => (showLightbox = false)}
	onkeydown={(e) => {
		if (e.key === 'ArrowLeft') prevImage();
		else if (e.key === 'ArrowRight') nextImage();
	}}
>
	{#if showLightbox}
		<!-- Clicking the dark area around the photo closes it (Escape and the
		     Close button do the same for keyboard users). -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class="relative flex h-[100dvh] w-screen items-center justify-center p-4"
			onclick={(e) => {
				if (e.target === e.currentTarget) closeLightbox();
			}}
			ontouchstart={handleTouchStart}
			ontouchend={handleTouchEnd}
		>
			<img
				src={imageUrl(currentImage, 1600)}
				srcset={imageSrcset(currentImage, 1600)}
				sizes="100vw"
				alt={product.name}
				class="max-h-[90vh] max-w-full rounded-md object-contain"
			/>

			<button
				type="button"
				class="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
				onclick={closeLightbox}
				aria-label="Close"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="1.5"
					stroke="currentColor"
					class="h-6 w-6"
					aria-hidden="true"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path>
				</svg>
			</button>

			{#if images.length > 1}
				<button
					type="button"
					class="absolute top-1/2 left-4 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
					onclick={prevImage}
					aria-label="Previous image"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2"
						stroke="currentColor"
						class="h-6 w-6"
						aria-hidden="true"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5"
						></path>
					</svg>
				</button>
				<button
					type="button"
					class="absolute top-1/2 right-4 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white"
					onclick={nextImage}
					aria-label="Next image"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2"
						stroke="currentColor"
						class="h-6 w-6"
						aria-hidden="true"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"
						></path>
					</svg>
				</button>

				<p
					class="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white"
					aria-live="polite"
				>
					{currentImageIndex + 1} / {images.length}
				</p>
			{/if}
		</div>
	{/if}
</dialog>
