<script>
	import { addToCart } from '#lib/stores/cart.js';
	import { track } from '@vercel/analytics';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import AdminProductControls from '#lib/components/admin/AdminProductControls.svelte';
	import { imageUrl, imageSrcset } from '#lib/utils/image.js';

	/**
	 * @type {{
	 *   id: string;
	 *   name: string;
	 *   slug: string;
	 *   price: number;
	 *   compare_at_price?: number | null;
	 *   image_url: string[];
	 *   category?: string;
	 *   in_stock?: boolean;
	 *   available_quantity?: number | null;
	 *   created_at?: string | null;
	 *   colors?: string[] | null;
	 *   priority?: boolean;
	 *   condition?: string | null;
	 *   note?: string | null;
	 *   productSet?: { slug: string, name: string, member_count: number, min_price?: number | null } | null;
	 *   stock_quantity?: number | null;
	 *   bundle_component_ids?: string[] | null;
	 *   isAdmin?: boolean;
	 * }}
	 */
	let {
		id,
		name,
		slug,
		price,
		compare_at_price = null,
		image_url,
		category = '',
		in_stock: inStockProp = true,
		available_quantity: availableProp = null,
		created_at = null,
		colors = null,
		priority = false,
		condition = null,
		note = null,
		productSet = null,
		stock_quantity = null,
		bundle_component_ids = null,
		isAdmin = false
	} = $props();

	// An admin's stock change (AdminProductControls below) overrides the
	// loaded values until the page reloads.
	let adminOverride = $state(
		/** @type {{ in_stock: boolean, available_quantity: number | null } | null} */ (null)
	);
	let in_stock = $derived(adminOverride?.in_stock ?? inStockProp);
	let available_quantity = $derived(
		adminOverride ? adminOverride.available_quantity : availableProp
	);

	// Cards for a set's primary listing link to the set's own page
	// (which groups every piece/bundle onto one page) instead of this
	// specific item's slug, with `?item=` so it still lands pre-selected
	// on exactly this item — see src/routes/product/[slug]/+page.server.js.
	let href = $derived(productSet ? `/product/${productSet.slug}?item=${slug}` : `/product/${slug}`);

	// A grouped card's own listing is usually the fullest (priciest)
	// bundle — "From $143.99" is the honest, more inviting entry point
	// for a card that actually has 10 options behind it. The sale-price
	// strikethrough only ever describes one specific item's discount,
	// so it's suppressed here rather than shown next to a "from" price
	// it doesn't belong to.
	let isGrouped = $derived(!!productSet && productSet.member_count > 1);
	let displayPrice = $derived(
		isGrouped && productSet?.min_price != null ? productSet.min_price : price
	);

	let onSale = $derived(!isGrouped && !!compare_at_price && compare_at_price > price);
	let discountPercent = $derived(
		onSale ? Math.round((1 - price / (compare_at_price ?? price)) * 100) : 0
	);

	const LOW_STOCK_THRESHOLD = 3;
	let showCount = $derived(
		in_stock && available_quantity !== null && available_quantity !== undefined
	);
	let lowStock = $derived(
		in_stock &&
			available_quantity !== null &&
			available_quantity !== undefined &&
			available_quantity <= LOW_STOCK_THRESHOLD
	);

	// Use the first image from the array, or empty string if no images
	let displayImage = $derived(image_url && image_url.length > 0 ? image_url[0] : '');
	let imageLoaded = $state(false);
	let imageFailed = $state(false);
	let showPlaceholder = $derived(!displayImage || imageFailed);
	let added = $state(false);

	let isNew = $derived.by(() => {
		if (!created_at) return false;
		const ageDays = (Date.now() - new Date(created_at).getTime()) / (1000 * 60 * 60 * 24);
		return ageDays <= 7;
	});

	/** @param {MouseEvent} event */
	function handleAddToCart(event) {
		event.preventDefault();
		event.stopPropagation();

		addToCart({
			id,
			name,
			price,
			image_url: displayImage,
			slug,
			color: colors?.[0] ?? undefined
		});

		track('add_to_cart', {
			product_id: id,
			product_name: name,
			product_price: price,
			category,
			color: colors?.[0] ?? 'none',
			source: 'quick_add'
		});

		added = true;
		setTimeout(() => {
			added = false;
		}, 2000);
	}
</script>

<div class="flex flex-col gap-2">
	<div
		class="group relative flex-1 overflow-hidden rounded-xl bg-brand-bg shadow-card ring-1 ring-brand-light transition-all hover:shadow-card-hover hover:ring-brand-brown/30"
	>
		<a {href} class="block">
			<div class="relative aspect-square overflow-hidden bg-brand-bg">
				{#if showPlaceholder}
					<div
						class="flex h-full w-full flex-col items-center justify-center gap-2 bg-brand-light/20 text-brand-mid-text"
					>
						<svg
							class="h-10 w-10"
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
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M8.25 9.75a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
							/>
						</svg>
						<span class="text-xs font-medium">No Image</span>
					</div>
				{:else}
					<div
						class="absolute inset-0 animate-pulse bg-brand-light/30"
						class:hidden={imageLoaded}
						aria-hidden="true"
					></div>
					<img
						src={imageUrl(displayImage, 640)}
						srcset={imageSrcset(displayImage, 828)}
						sizes="(min-width: 1024px) 300px, (min-width: 640px) 33vw, 50vw"
						alt={name}
						class="relative h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105 {imageLoaded
							? 'opacity-100'
							: 'opacity-0'} {!in_stock ? 'grayscale' : ''}"
						loading={priority ? 'eager' : 'lazy'}
						fetchpriority={priority ? 'high' : undefined}
						onload={() => (imageLoaded = true)}
						onerror={() => (imageFailed = true)}
					/>
				{/if}
				<!-- One row, not two absolutely-positioned corners: on a narrow card a
			     long category ("Living Rooms") ran underneath the options badge and
			     was clipped mid-word. The category yields and ellipsises; the option
			     count never shrinks. -->
				{#if category || (productSet && productSet.member_count > 1)}
					<div class="absolute inset-x-2 bottom-2 flex items-end justify-between gap-1">
						{#if category}
							<!-- Two badges will not both fit on a phone-width grouped card, and
						     "5 options" is the one worth the space — a category clipped to
						     "Livi..." tells a shopper nothing. Hiding is done on a wrapper:
						     Badge sets its own `inline-flex`, which would outrank a `hidden`
						     passed in through its class prop. -->
							<span class="min-w-0 {isGrouped ? 'hidden sm:block' : 'block'}">
								<Badge tone="neutral" uppercase={false} class="max-w-full">
									<span class="truncate">{category}</span>
								</Badge>
							</span>
						{:else}
							<span></span>
						{/if}
						{#if productSet && productSet.member_count > 1}
							<Badge tone="neutral" uppercase={false} class="shrink-0">
								{productSet.member_count} options
							</Badge>
						{/if}
					</div>
				{/if}
				{#if onSale}
					<Badge tone="sale" class="absolute top-2 left-2">{discountPercent}% Off</Badge>
				{/if}
				{#if !in_stock}
					<Badge tone="sold" class="absolute top-2 right-2">Sold</Badge>
				{:else if lowStock}
					<Badge tone="low-stock" class="absolute top-2 right-2"
						>Only {available_quantity} left</Badge
					>
				{:else if isNew}
					<Badge tone="new" class="absolute top-2 right-2">New</Badge>
				{/if}
			</div>
			<div class="p-4 {in_stock ? 'pb-[4.5rem]' : ''}">
				<h3
					class="text-sm font-bold text-brand-dark transition-colors group-hover:text-brand-brown"
				>
					{name}
				</h3>
				{#if condition || note}
					<!-- Condition / policy line. Wording lives in $lib/constants/policy.js (owner to confirm). -->
					<p class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-brand-mid-text">
						{#if condition}
							<span
								class="rounded-[var(--radius-sm)] bg-brand-light/60 px-1.5 py-0.5 font-semibold text-brand-dark"
								>{condition}</span
							>
						{/if}
						{#if note}<span>{note}</span>{/if}
					</p>
				{/if}
				<div class="mt-1 flex flex-wrap items-baseline gap-x-2">
					{#if isGrouped}
						<p class="text-lg font-medium text-brand-brown-text">From ${displayPrice.toFixed(2)}</p>
					{:else}
						<p class="text-lg font-medium text-brand-brown-text">${displayPrice.toFixed(2)}</p>
						{#if onSale}
							<p class="text-sm text-brand-mid-text line-through">
								${(compare_at_price ?? 0).toFixed(2)}
							</p>
						{/if}
					{/if}
					{#if showCount && !lowStock && !isGrouped}
						<p class="text-xs text-brand-mid-text">{available_quantity} in stock</p>
					{/if}
				</div>
			</div>
		</a>

		{#if isGrouped}
			<Button
				{href}
				size="sm"
				variant="outline"
				class="absolute right-3 bottom-3 left-3 min-h-11 !bg-white !text-sm"
			>
				View Options
			</Button>
		{:else if in_stock}
			<Button
				onclick={handleAddToCart}
				size="sm"
				class="absolute right-3 bottom-3 left-3 min-h-11 !text-sm {added
					? '!bg-green-600 hover:!bg-green-600'
					: ''}"
			>
				{added ? 'Added ✓' : 'Add to Cart'}
			</Button>
		{/if}
	</div>
	{#if isAdmin}
		<AdminProductControls
			product={{ id, name, stock_quantity, in_stock, bundle_component_ids }}
			onupdate={(f) =>
				(adminOverride = { in_stock: f.in_stock, available_quantity: f.available_quantity })}
		/>
	{/if}
</div>
