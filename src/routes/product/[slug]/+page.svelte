<!-- Product Detail Page — also serves as a set's grouped page when
     data.members has more than one entry (see +page.server.js) -->
<script>
	import { tick } from 'svelte';
	import { jsonLd } from '$lib/utils/jsonLd.js';
	import { formatDescriptionHtml, splitFeatures } from '$lib/utils/description.js';
	import { cardCondition, conditionForProduct } from '$lib/constants/condition.js';
	import { imageUrl, imageSrcset } from '$lib/utils/image.js';
	import { addToCart } from '$lib/stores/cart.js';
	import { getColorName } from '$lib/constants/colors.js';
	import { track } from '@vercel/analytics';
	import { trackAd } from '$lib/ads.js';
	import { replaceState, goto } from '$app/navigation';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';
	import { EXCHANGE_ONLY_LABEL } from '$lib/constants/policy.js';
	import FulfilmentInfo from '$lib/components/product/FulfilmentInfo.svelte';
	import StickyBuyBar from '$lib/components/product/StickyBuyBar.svelte';
	import { page } from '$app/stores';
	import PriceTag from '$lib/components/ui/PriceTag.svelte';
	import ProductCard from '$lib/components/ProductCard.svelte';
	import { formatPrice } from '$lib/utils/price.js';
	import { pieceKinds, shortenPieces } from '$lib/utils/setTitle.js';
	import { hasRoomPhoto, listingFacts } from '$lib/utils/listingFacts.js';
	import { WASHER_DRYER_SLUG } from '$lib/constants/shop.js';
	import AdminProductControls from '$lib/components/admin/AdminProductControls.svelte';
	import { hiddenProductIds } from '$lib/stores/adminUndo.js';

	/**
	 * @type {{ data: {
	 *   members: any[], selectedId: string, set: any, categoryLabel: string,
	 *   categorySlug: string | null, canonicalUrl: string,
	 *   related: any[], relatedIsWasherDryer: boolean
	 * } }}
	 */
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
	let isAdmin = $derived(!!$page.data?.isAdmin);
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
			const rest = m.name.slice(finishPrefix.length);
			// Only a whole word: "White/Gray Line King Bed" keeps its "White".
			if (/^\s/.test(rest) && rest.trim()) return rest.trim();
		}
		return shortenPieces(m.name);
	}
	// "Sofa" first, features second, when a long name hides what the piece is.
	let kinds = $derived(pieceKinds(members));
	/** @param {any} m @returns {{ title: string, note: string }} */
	function optionText(m) {
		const text = pieceLabel(m);
		const kind = kinds.get(m.id);
		return kind && text.length > 40 ? { title: kind, note: text } : { title: text, note: '' };
	}
	// The set's name without its trailing stock code, e.g. "(U105)".
	let setLabel = $derived(data.set?.name.replace(/\s*\([a-z]*\d[a-z0-9-]*\)\s*$/i, '') ?? '');

	let optionGroups = $derived(
		[
			{ title: 'Sets', items: sortedMembers.filter((m) => m.bundle_component_ids?.length) },
			{
				title: 'Single pieces',
				items: sortedMembers.filter((m) => !m.bundle_component_ids?.length)
			}
		].filter((g) => g.items.length)
	);
	// Phones show the first few options until asked, plus the selected one.
	const PHONE_OPTIONS = 6;
	let showAllOptions = $state(false);
	$effect(() => {
		data.members;
		showAllOptions = false;
	});
	let phoneHidden = $derived(
		new Set(
			showAllOptions
				? []
				: sortedMembers
						.slice(PHONE_OPTIONS)
						.filter((m) => m.id !== product.id)
						.map((m) => m.id)
		)
	);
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
		return savings >= 1 ? savings : null;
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
		replaceState(url, {});
	}

	let productCondition = $derived(conditionForProduct(product));

	let onSale = $derived(!!product.compare_at_price && product.compare_at_price > product.price);
	let discountPercent = $derived(
		onSale ? Math.round((1 - product.price / (product.compare_at_price ?? product.price)) * 100) : 0
	);

	let facts = $derived([
		...(productCondition ? [productCondition.label] : []),
		...listingFacts(product)
	]);
	let features = $derived(splitFeatures(product.description, product.name));
	let lowStock = $derived(
		product.available_quantity !== null &&
			product.available_quantity !== undefined &&
			product.available_quantity <= 3
	);

	let relatedProducts = $derived((data.related ?? []).filter((p) => !$hiddenProductIds.has(p.id)));
	let relatedHeading = $derived(
		data.relatedIsWasherDryer
			? 'More washers & dryers'
			: `More ${(categoryLabel || 'items').toLowerCase()}`
	);
	let relatedHref = $derived(
		data.relatedIsWasherDryer
			? `/shop/${WASHER_DRYER_SLUG}`
			: data.categorySlug
				? `/shop/${data.categorySlug}`
				: '/shop'
	);

	// The buy column stays on screen while scrolling only if all of it fits.
	let buyColumnHeight = $state(0);
	let windowHeight = $state(0);
	let buyColumnFits = $derived(buyColumnHeight + 128 < windowHeight);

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
				// Owner rule: appliances are used unless the listing says scratch and
				// dent, furniture is new. Omitted when the category is unrecognised.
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
				...(categoryLabel
					? [
							{
								'@type': 'ListItem',
								position: 2,
								name: categoryLabel,
								item:
									canonicalUrl && data.categorySlug
										? new URL(`/shop/${data.categorySlug}`, canonicalUrl).href
										: undefined
							}
						]
					: []),
				{
					'@type': 'ListItem',
					position: categoryLabel ? 3 : 2,
					name: product.name,
					item: canonicalUrl || undefined
				}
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
			const item = { id: product.id, name: product.name, price: Number(product.price) };
			trackAd((ads) => ads.viewItem(item));
		}
	});

	// Image gallery state
	let images = $derived(product.image_url || []);
	// Furniture photos come wide and tall; show them whole instead of cropping a set.
	let roomPhotos = $derived(['BEDROOMS', 'LIVING_ROOMS'].includes(product.category));
	let currentImageIndex = $state(0);
	let currentImage = $derived(images[currentImageIndex] || '');

	// Switching pieces should start back at that piece's own lead photo.
	$effect(() => {
		product.id;
		currentImageIndex = 0;
		// Indices belong to one product's photos; related links reuse this page.
		failedImages = new Set();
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
	let zoomed = $state(false);
	/** @type {HTMLDivElement | undefined} */
	let zoomEl = $state();

	/** Magnify where the shopper tapped; tap again to go back. @param {MouseEvent} e */
	async function toggleZoom(e) {
		const box = /** @type {HTMLElement} */ (e.currentTarget).getBoundingClientRect();
		// Keyboard presses have no position: use the middle.
		const x = e.detail ? (e.clientX - box.left) / box.width : 0.5;
		const y = e.detail ? (e.clientY - box.top) / box.height : 0.5;
		zoomed = !zoomed;
		await tick();
		if (!zoomed || !zoomEl) return;
		zoomEl.scrollLeft = x * zoomEl.scrollWidth - zoomEl.clientWidth / 2;
		zoomEl.scrollTop = y * zoomEl.scrollHeight - zoomEl.clientHeight / 2;
	}
	/** @type {HTMLDialogElement | undefined} */
	let lightboxEl = $state();

	function openLightbox() {
		if (images.length === 0 || mainImageFailed) return;
		zoomed = false;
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
		zoomed = false;
		if (images.length > 1) {
			currentImageIndex = (currentImageIndex + 1) % images.length;
		}
	}

	function prevImage() {
		zoomed = false;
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
		trackAd((ads) =>
			ads.addToCart({ id: product.id, name: product.name, price: Number(product.price) })
		);

		addedKey = cartKey;
	}

	/** @type {Record<string, string>} */
	const unitLabels = { in: '"', cm: ' cm', ft: ' ft' };
</script>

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

<svelte:window bind:innerHeight={windowHeight} />

<div class="mx-auto max-w-7xl px-4 pt-1 pb-10 sm:px-6 sm:pt-4 lg:px-8">
	<nav aria-label="Breadcrumb" class="-mt-1 -mb-1 sm:mt-0 sm:mb-4">
		<ol role="list" class="flex min-w-0 items-center gap-2 text-sm text-brand-mid-text">
			<li class="shrink-0">
				<a
					href="/shop"
					class="-mx-1.5 inline-flex min-h-11 items-center px-1.5 hover:text-brand-dark">Shop</a
				>
			</li>
			{#if categoryLabel}
				<li class="shrink-0" aria-hidden="true">/</li>
				<li class="shrink-0">
					{#if data.categorySlug}
						<a
							href="/shop/{data.categorySlug}"
							class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-brand-dark"
							>{categoryLabel}</a
						>
					{:else}
						<span>{categoryLabel}</span>
					{/if}
				</li>
			{/if}
			<li class="shrink-0" aria-hidden="true">/</li>
			<li class="min-w-0 truncate font-semibold text-brand-dark" aria-current="page">
				{shortenPieces(product.name)}
			</li>
		</ol>
	</nav>

	<div class="lg:grid lg:grid-cols-[7fr_5fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-10">
		<!-- Product Image Gallery -->
		<div class="flex min-w-0 flex-col gap-2 sm:gap-4 lg:col-start-1 lg:row-start-1">
			<!-- Main Image. The image itself is the zoom button; the arrows are
			     siblings (not nested inside it) so each control is its own
			     button. Arrows are always shown on touch-size screens, where
			     there is no hover; swipe also changes photos there. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="group relative -mx-4 overflow-hidden bg-brand-bg sm:mx-0 {roomPhotos
					? 'aspect-[4/3]'
					: 'aspect-square'} sm:rounded-[var(--radius-xl)]"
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
							sizes="(min-width: 1280px) 700px, (min-width: 1024px) 58vw, 100vw"
							alt={product.name}
							class="h-full w-full {roomPhotos
								? 'object-contain'
								: 'object-cover'} object-center transition-transform duration-500 group-hover:scale-105"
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
								/>
							</svg>
							<span class="text-sm font-medium">No Image Available</span>
						</span>
					{/if}

					<span
						class="absolute right-4 bottom-4 rounded-full bg-white/90 p-2 text-brand-dark opacity-70 transition-opacity group-hover:opacity-100"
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
							/>
						</svg>
					</span>
				</button>

				<!-- Navigation arrows (only show if multiple images) -->
				{#if images.length > 1}
					<button
						type="button"
						class="absolute top-1/2 left-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brand-dark transition-opacity hover:bg-white focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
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
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M15.75 19.5L8.25 12l7.5-7.5"
							/>
						</svg>
					</button>
					<button
						type="button"
						class="absolute top-1/2 right-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brand-dark transition-opacity hover:bg-white focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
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
							<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
						</svg>
					</button>
					<p
						class="pointer-events-none absolute bottom-4 left-4 rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-brand-dark tabular-nums sm:hidden"
						aria-hidden="true"
					>
						{currentImageIndex + 1} / {images.length}
					</p>
				{/if}
			</div>
			<!-- Thumbnail Gallery -->
			{#if images.length > 1}
				<div class="flex gap-2 overflow-x-auto pb-1">
					{#each images as img, index (index)}
						<button
							type="button"
							class="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-[var(--radius-md)] border-2 transition-colors sm:h-20 sm:w-20 {index ===
							currentImageIndex
								? 'border-brand-action'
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
										/>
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
		<div
			bind:clientHeight={buyColumnHeight}
			class="mt-1 min-w-0 sm:mt-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 {buyColumnFits
				? 'lg:sticky lg:top-24'
				: ''}"
		>
			<!-- When this is a set, the set's own name sits above the selected
			     item's name; the selector below picks the item. -->
			{#if data.set}
				<p class="text-sm font-semibold text-brand-mid-text">{setLabel}</p>
			{/if}
			<h1 class="text-2xl font-extrabold break-words text-brand-dark sm:text-3xl">
				{shortenPieces(product.name)}
			</h1>
			<!-- Phones put the price straight under the name, so it shows without scrolling. -->
			<div class="mt-2 flex flex-col-reverse gap-2 sm:flex-col sm:gap-3">
				{#if facts.length}
					<!-- Condition comes from the same rule as the JSON-LD itemCondition. -->
					<ul class="flex flex-wrap gap-1.5">
						{#each facts as fact (fact)}
							<li
								class="rounded-[var(--radius-sm)] bg-brand-bg px-2 py-0.5 text-sm font-medium text-brand-dark"
							>
								{fact}
							</li>
						{/each}
					</ul>
				{/if}

				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<PriceTag price={product.price} size="lg" />
					{#if onSale}
						<p class="text-lg text-brand-mid-text line-through">
							<span class="sr-only">Was </span>{formatPrice(product.compare_at_price ?? 0)}
						</p>
						<p class="font-bold text-brand-dark">{discountPercent}% off</p>
					{/if}
					<p
						class="text-sm font-semibold {!product.in_stock || lowStock
							? 'text-brand-red'
							: 'text-brand-mid-text'}"
					>
						{#if !product.in_stock}
							Sold
						{:else if lowStock}
							Only {product.available_quantity} left
						{:else if product.available_quantity !== null && product.available_quantity !== undefined}
							{product.available_quantity} in stock
						{:else}
							In stock
						{/if}
					</p>
				</div>
			</div>

			{#if productCondition?.label === 'Used'}
				<p class="mt-3 text-brand-mid-text">
					Used, and fixed and inspected by the store before sale.
				</p>
			{:else if productCondition?.label === 'Scratch and dent'}
				<p class="mt-3 text-brand-mid-text">
					Scratch and dent, so expect some marks on the outside.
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

			<!-- Piece / bundle selector, only for sets with more than one member.
			     Picking one swaps price, description, stock and images and
			     retargets Add to cart, with no page reload. -->
			{#if sortedMembers.length > 1}
				<div class="mt-6">
					<h2 class="text-base font-bold text-brand-dark">Choose your set or piece</h2>
					{#each optionGroups as group (group.title)}
						{#if optionGroups.length > 1}
							<h3
								class="mt-3 text-sm font-semibold text-brand-mid-text {group.items.every((m) =>
									phoneHidden.has(m.id)
								)
									? 'max-sm:hidden'
									: ''}"
							>
								{group.title}
							</h3>
						{/if}
						<div class="mt-2 grid grid-cols-1 gap-2">
							{#each group.items as m (m.id)}
								{@const savings = bundleSavings(m)}
								{@const isSelected = m.id === product.id}
								{@const text = optionText(m)}
								<button
									type="button"
									onclick={() => selectMember(m.id)}
									aria-pressed={isSelected}
									class="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-md)] border-2 px-3 py-2 text-left text-sm transition-colors {isSelected
										? 'border-brand-action bg-brand-bg'
										: 'border-brand-light hover:border-brand-mid'} {phoneHidden.has(m.id)
										? 'max-sm:hidden'
										: ''}"
								>
									<span class="min-w-0">
										<span class="block font-medium text-brand-dark">{text.title}</span>
										{#if text.note}
											<span class="block text-brand-mid-text">{text.note}</span>
										{/if}
										{#if !m.in_stock}
											<span class="block text-brand-red">Sold out</span>
										{:else if savings}
											<span class="block text-brand-mid-text"
												>Save {formatPrice(savings)} compared with buying separately</span
											>
										{/if}
									</span>
									<span class="shrink-0 font-semibold text-brand-dark">{formatPrice(m.price)}</span>
								</button>
							{/each}
						</div>
					{/each}
					{#if phoneHidden.size > 0}
						<button
							type="button"
							onclick={() => (showAllOptions = true)}
							class="mt-2 min-h-11 w-full font-semibold text-brand-action underline underline-offset-2 sm:hidden"
							>Show all {sortedMembers.length} options</button
						>
					{/if}
				</div>
			{/if}

			<!-- Color Selection -->
			{#if product.colors?.length === 1}
				<p class="mt-5 text-sm text-brand-dark">
					<span class="font-bold">Color:</span>
					{getColorName(product.colors[0])}
				</p>
			{:else if product.colors && product.colors.length > 1}
				<div class="mt-5">
					<p class="text-sm text-brand-dark">
						<span class="font-bold">Color:</span>
						{selectedColor ? getColorName(selectedColor) : ''}
					</p>
					<div class="mt-2 flex flex-wrap gap-2">
						{#each product.colors as color (color)}
							<button
								type="button"
								class="flex h-11 w-11 items-center justify-center rounded-full border-2 {selectedColor ===
								color
									? 'border-brand-action'
									: 'border-transparent hover:border-brand-light'}"
								aria-label="Select color {getColorName(color)}"
								aria-pressed={selectedColor === color}
								onclick={() => (selectedColor = color)}
							>
								<span
									aria-hidden="true"
									class="h-8 w-8 rounded-full border border-black/15"
									style="background-color: {color}"
								></span>
							</button>
						{/each}
					</div>
				</div>
			{/if}

			<!-- Add to cart -->
			<div class="mt-5">
				{#if product.in_stock}
					<div bind:this={buyEl}>
						<button
							type="button"
							onclick={handleAddToCart}
							aria-disabled={added}
							class="flex min-h-14 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] px-6 py-3 text-lg font-bold text-white transition-colors {added
								? 'cursor-default bg-brand-mid-text'
								: 'bg-brand-action hover:bg-brand-action-hover'}"
						>
							{#if added}
								<svg
									class="h-5 w-5 shrink-0"
									viewBox="0 0 20 20"
									fill="currentColor"
									aria-hidden="true"
								>
									<path
										fill-rule="evenodd"
										d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
										clip-rule="evenodd"
									/>
								</svg>
								Added to cart
							{:else}
								Add to cart
							{/if}
						</button>
					</div>
				{:else}
					<p class="font-semibold text-brand-dark">This item has sold.</p>
					<a
						href="/shop"
						class="mt-2 flex min-h-14 w-full items-center justify-center rounded-[var(--radius-md)] bg-brand-action px-6 text-lg font-bold text-white hover:bg-brand-action-hover"
						>Browse similar items</a
					>
				{/if}

				<div role="status">
					{#if added}
						<div class="mt-3 rounded-[var(--radius-lg)] border border-brand-action bg-brand-bg p-4">
							<p class="font-semibold text-brand-dark">{product.name} is in your cart.</p>
							<a
								href="/cart"
								class="mt-3 flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-brand-dark px-4 py-2 font-semibold text-white hover:bg-brand-action"
								>View cart and check out</a
							>
							<a
								href="/shop"
								class="mt-1 flex min-h-11 items-center justify-center text-sm font-semibold text-brand-action underline"
								>Keep shopping</a
							>
						</div>
					{/if}
				</div>

				<a
					href="tel:{STORE_PHONE_TEL}"
					class="mt-3 flex min-h-12 w-full items-center justify-center rounded-[var(--radius-md)] border border-brand-action px-4 py-2 text-center font-semibold text-brand-action hover:bg-brand-bg"
					>Call {STORE_PHONE_DISPLAY} about this item</a
				>
				{#if product.in_stock && EXCHANGE_ONLY_LABEL}
					<p class="mt-3 text-sm text-brand-mid-text">{EXCHANGE_ONLY_LABEL}.</p>
				{/if}
			</div>

			{#if product.in_stock}
				<FulfilmentInfo />
			{/if}
		</div>

		<!-- Details: under the photos on large screens, after the buy box on phones. -->
		<div class="mt-8 min-w-0 lg:col-start-1 lg:row-start-2 lg:mt-10">
			<section aria-labelledby="about-heading" class="border-t border-brand-light pt-6">
				<h2 id="about-heading" class="text-xl font-bold text-brand-dark">About this item</h2>
				{#if features}
					<ul class="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
						{#each features as feature, i (i)}
							<li class="flex items-start gap-2 text-brand-dark">
								<span class="mt-0.5 text-brand-action">
									<svg
										class="h-5 w-5 shrink-0"
										viewBox="0 0 20 20"
										fill="currentColor"
										aria-hidden="true"
									>
										<path
											fill-rule="evenodd"
											d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
											clip-rule="evenodd"
										/>
									</svg>
								</span>
								<span class="min-w-0 break-words">{feature}</span>
							</li>
						{/each}
					</ul>
				{:else if product.description}
					<div class="mt-4 leading-relaxed break-words whitespace-pre-line text-brand-dark">
						{@html formatDescriptionHtml(product.description)}
					</div>
				{:else}
					<p class="mt-4 text-brand-mid-text">No description available.</p>
				{/if}
			</section>

			{#if product.dimensions}
				<section class="mt-8 border-t border-brand-light pt-6">
					<h2 class="text-xl font-bold text-brand-dark">Dimensions</h2>
					<dl class="mt-3 grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1">
						{#each [['Width', product.dimensions.width], ['Height', product.dimensions.height], ['Depth', product.dimensions.depth]] as [label, value] (label)}
							{#if value}
								<dt class="text-brand-mid-text">{label}</dt>
								<dd class="text-brand-dark">{value}{unitLabels[product.dimensions.unit] ?? '"'}</dd>
							{/if}
						{/each}
					</dl>
				</section>
			{/if}
		</div>
	</div>

	{#if relatedProducts.length}
		<section aria-labelledby="related-heading" class="mt-12 border-t border-brand-light pt-8">
			<div class="mb-4 flex items-center justify-between gap-4">
				<h2 id="related-heading" class="text-xl font-bold text-brand-dark sm:text-2xl">
					{relatedHeading}
				</h2>
				<a
					href={relatedHref}
					class="inline-flex min-h-11 shrink-0 items-center font-semibold text-brand-action underline underline-offset-2"
					>See all</a
				>
			</div>
			<div class="grid grid-flow-dense grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
				{#each relatedProducts as item (item.id)}
					<ProductCard
						wide={hasRoomPhoto(item)}
						id={item.id}
						name={item.name}
						slug={item.slug}
						price={Number(item.price)}
						compare_at_price={item.compare_at_price != null ? Number(item.compare_at_price) : null}
						image_url={item.image_url}
						category={item.categoryLabel || item.category}
						in_stock={item.in_stock}
						available_quantity={item.available_quantity}
						created_at={item.created_at}
						colors={item.colors}
						condition={cardCondition(item)}
						facts={listingFacts(item)}
						productSet={item.product_sets}
						stock_quantity={item.stock_quantity}
						bundle_component_ids={item.bundle_component_ids}
						{isAdmin}
					/>
				{/each}
			</div>
		</section>
	{/if}
</div>

{#if product.in_stock}
	<StickyBuyBar
		target={buyEl}
		name={shortenPieces(product.name)}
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
			ontouchend={(e) => {
				// While magnified, a drag moves around the photo.
				if (!zoomed) handleTouchEnd(e);
			}}
		>
			<div
				bind:this={zoomEl}
				class={zoomed ? 'absolute inset-0 overflow-auto overscroll-contain' : 'contents'}
			>
				<button
					type="button"
					class={zoomed ? 'block w-[250vw] cursor-zoom-out lg:w-[180vw]' : 'cursor-zoom-in'}
					onclick={toggleZoom}
					aria-label={zoomed ? 'Show the whole photo' : 'Magnify photo'}
				>
					<img
						src={imageUrl(currentImage, 1600)}
						srcset={imageSrcset(currentImage, 1600)}
						sizes={zoomed ? '250vw' : '100vw'}
						alt={product.name}
						class={zoomed ? 'w-full' : 'max-h-[90vh] max-w-full rounded-md object-contain'}
					/>
				</button>
			</div>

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
					<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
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
						<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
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
						<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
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
