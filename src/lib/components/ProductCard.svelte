<script>
	import { addToCart } from '$lib/stores/cart.js';
	import { track } from '@vercel/analytics';
	import { trackAd } from '$lib/ads.js';
	import Badge from '$lib/components/ui/Badge.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import AdminProductControls from '$lib/components/admin/AdminProductControls.svelte';
	import PriceTag from '$lib/components/ui/PriceTag.svelte';
	import { imageUrl, imageSrcset } from '$lib/utils/image.js';
	import { formatPrice } from '$lib/utils/price.js';
	import { setTitle, tidyName } from '$lib/utils/setTitle.js';

	/**
	 * @type {{
	 *   wide?: boolean;
	 *   piece?: boolean;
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
	 *   facts?: string[];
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
		facts = [],
		productSet = null,
		stock_quantity = null,
		bundle_component_ids = null,
		isAdmin = false,
		// Room photos are wide, so a square crop would cut pieces off a set.
		wide = false,
		piece = false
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
	// Search also finds single pieces of a set. Those cards are about the piece.
	let isGrouped = $derived(!!productSet && productSet.member_count > 1 && !piece);
	let displayPrice = $derived(
		isGrouped && productSet?.min_price != null ? productSet.min_price : price
	);

	let title = $derived(
		isGrouped
			? setTitle({
					setName: productSet?.name,
					name,
					colors,
					isBundle: !!bundle_component_ids?.length
				})
			: tidyName(name)
	);
	let details = $derived(
		[condition, ...facts, isGrouped ? `${productSet?.member_count} options` : null].filter(Boolean)
	);

	let onSale = $derived(!isGrouped && !!compare_at_price && compare_at_price > price);
	let discountPercent = $derived(
		onSale ? Math.round((1 - price / (compare_at_price ?? price)) * 100) : 0
	);

	const LOW_STOCK_THRESHOLD = 3;
	let lowStock = $derived(
		in_stock &&
			available_quantity !== null &&
			available_quantity !== undefined &&
			available_quantity <= LOW_STOCK_THRESHOLD
	);

	// Use the first image from the array, or empty string if no images
	let displayImage = $derived(image_url && image_url.length > 0 ? image_url[0] : '');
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
		trackAd((ads) => ads.addToCart({ id, name, price: Number(price) }));

		added = true;
		setTimeout(() => {
			added = false;
		}, 2000);
	}
</script>

<div class="flex flex-col gap-2 {wide ? 'max-sm:col-span-2' : ''}">
	<div class="group relative flex flex-1 flex-col">
		<a {href} class="flex flex-1 flex-col rounded-[var(--radius-xl)]">
			<div
				class="relative overflow-hidden rounded-[var(--radius-xl)] bg-brand-bg {wide
					? 'aspect-[8/5]'
					: 'aspect-square'}"
			>
				{#if showPlaceholder}
					<div
						class="flex h-full w-full items-center justify-center text-sm font-medium text-brand-mid-text"
					>
						Photo coming soon
					</div>
				{:else}
					<img
						src={imageUrl(displayImage, 640)}
						srcset={imageSrcset(displayImage, wide ? 1080 : 640)}
						sizes="(min-width: 1024px) 300px, (min-width: 640px) 33vw, {wide ? '100vw' : '50vw'}"
						alt={title}
						class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] {!in_stock
							? 'grayscale'
							: ''}"
						loading={priority ? 'eager' : 'lazy'}
						fetchpriority={priority ? 'high' : undefined}
						onerror={() => (imageFailed = true)}
					/>
				{/if}
				{#if !in_stock}
					<Badge tone="sold" uppercase={false} class="absolute top-2 left-2">Sold</Badge>
				{:else if lowStock}
					<Badge tone="low-stock" uppercase={false} class="absolute top-2 left-2"
						>Only {available_quantity} left</Badge
					>
				{:else if isNew}
					<Badge tone="new" uppercase={false} class="absolute top-2 left-2">Just in</Badge>
				{/if}
			</div>
			<!-- Under the photo, so it never covers part of the set. -->
			<PriceTag price={displayPrice} from={isGrouped} size="sm" class="mt-3" />
			<div class="flex-1 pt-2">
				<h3
					class="line-clamp-2 text-[0.95rem] leading-snug font-bold group-hover:underline group-hover:underline-offset-2 sm:text-base"
				>
					{title}
				</h3>
				{#if details.length}
					<p class="mt-1 text-sm leading-snug text-brand-mid-text">{details.join(' · ')}</p>
				{/if}
				{#if onSale}
					<p class="mt-1 text-sm text-brand-mid-text">
						<s>{formatPrice(compare_at_price ?? 0)}</s>
						<span class="font-semibold text-brand-dark">{discountPercent}% off</span>
					</p>
				{/if}
			</div>
		</a>

		{#if isGrouped}
			<Button
				{href}
				variant="outline"
				class="mt-3 min-h-11 w-full"
				aria-label="See options for {title}"
			>
				See options
			</Button>
		{:else if in_stock}
			<Button
				onclick={handleAddToCart}
				variant={added ? 'secondary' : 'primary'}
				class="mt-3 min-h-11 w-full"
				aria-label={added ? `${title} added to cart` : `Add ${title} to cart`}
			>
				{added ? 'Added' : 'Add to cart'}
			</Button>
		{/if}
	</div>
	{#if isAdmin}
		<AdminProductControls
			product={{ id, name, stock_quantity, in_stock, bundle_component_ids }}
			set={isGrouped ? productSet : null}
			onupdate={(f) =>
				(adminOverride = { in_stock: f.in_stock, available_quantity: f.available_quantity })}
		/>
	{/if}
</div>
