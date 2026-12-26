<!-- Home page -->
<script>
	import { jsonLd } from '$lib/utils/jsonLd.js';
	import ProductCard from '$lib/components/ProductCard.svelte';
	import DeliveryEstimate from '$lib/components/product/DeliveryEstimate.svelte';
	import HolidayHours from '$lib/components/seasonal/HolidayHours.svelte';
	import StoreStatus from '$lib/components/StoreStatus.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import PriceTag from '$lib/components/ui/PriceTag.svelte';
	import CategoryIcon from '$lib/components/CategoryIcon.svelte';
	import { formatPrice } from '$lib/utils/price.js';
	import { imageUrl, imageSrcset } from '$lib/utils/image.js';
	import { hasRoomPhoto, listingFacts } from '$lib/utils/listingFacts.js';
	import { DEFAULT_OG_IMAGE } from '$lib/constants/seo.js';
	import { EXCHANGE_ONLY_LABEL } from '$lib/constants/policy.js';
	import { cardCondition } from '$lib/constants/condition.js';
	import { STORE_HOURS, openStatus } from '$lib/constants/hours.js';
	import { APPLIANCE_SHELVES, WASHER_DRYER_SLUG } from '$lib/constants/shop.js';
	import {
		DELIVERY_LIMIT_MILES,
		DELIVERY_TIERS,
		STORE_ADDRESS,
		STORE_PHONE_DISPLAY,
		STORE_PHONE_TEL,
		formatUsd
	} from '$lib/constants/delivery.js';
	import { page } from '$app/stores';
	import { hiddenProductIds } from '$lib/stores/adminUndo.js';

	let { data } = $props();
	let quotes = $derived(/** @type {any[]} */ (data.quotes) ?? []);
	let newArrivals = $derived(
		/** @type {any[]} */ (data.newArrivals ?? []).filter((p) => !$hiddenProductIds.has(p.id))
	);
	let washerDryers = $derived(
		/** @type {any[]} */ (data.washerDryers ?? []).filter((p) => !$hiddenProductIds.has(p.id))
	);
	let kitchen = $derived(
		/** @type {any[]} */ (data.kitchen ?? []).filter((p) => !$hiddenProductIds.has(p.id))
	);
	let canonicalUrl = $derived(/** @type {any} */ (data).canonicalUrl ?? '');
	let ogImage = $derived($page.url.origin + DEFAULT_OG_IMAGE);

	/** @param {string} slug */
	const shopLink = (slug) =>
		$page.data?.navCategories?.some((/** @type {{ slug: string }} */ c) => c.slug === slug)
			? `/shop/${slug}`
			: '/shop';

	// The store's two sides, straight from the first screen.
	let doors = $derived([
		{
			href: `/shop/${WASHER_DRYER_SLUG}`,
			title: 'Washers & dryers',
			text: 'Used, fixed and inspected before sale',
			photo: data.photos?.washers,
			from: data.washerDryerFrom
		},
		{
			href: shopLink('bedrooms'),
			title: 'Bedroom & living room',
			text: 'New furniture, by the piece or the set',
			photo: data.photos?.bedrooms,
			from: data.furnitureFrom,
			fromLabel: 'Pieces from'
		}
	]);

	let rooms = $derived(
		[
			{ slug: 'bedrooms', title: 'Bedrooms', photo: data.photos?.bedrooms },
			{ slug: 'living-rooms', title: 'Living rooms', photo: data.photos?.livingRooms }
		].filter((r) => r.photo)
	);

	const minDelivery = formatUsd(Math.min(...DELIVERY_TIERS.map((t) => t.price)));
	const mapQuery = encodeURIComponent(STORE_ADDRESS);
	const today = openStatus()?.weekday;

	let websiteJsonLd = $derived(
		jsonLd({
			'@context': 'https://schema.org',
			'@type': 'WebSite',
			name: "Henry's Liquidation Store",
			url: canonicalUrl || undefined,
			potentialAction: canonicalUrl
				? {
						'@type': 'SearchAction',
						target: `${canonicalUrl}shop?search={search_term_string}`,
						'query-input': 'required name=search_term_string'
					}
				: undefined
		})
	);
	const pageTitle = "Henry's Liquidation Store | Furniture & Appliances at Liquidation Prices";
	const pageDescription =
		'Used washers and dryers, fixed and inspected before sale, fridges, stoves and new furniture at liquidation prices in Lafayette, IN. Pick up free or get delivery.';

	const more =
		'inline-flex min-h-11 shrink-0 items-center font-bold text-brand-action underline underline-offset-4 hover:text-brand-dark';
</script>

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
	{@html `<script type="application/ld+json">${websiteJsonLd}</script>`}
</svelte:head>

{#snippet productGrid(
	/** @type {any[]} */ products,
	/** @type {number} */ eager,
	/** @type {string} */ phoneLimit
)}
	<div
		class="mt-6 grid grid-flow-dense grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 {phoneLimit}"
	>
		{#each products as product, i (product.id)}
			<ProductCard
				wide={hasRoomPhoto(product)}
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
				priority={i < eager}
				condition={cardCondition(product)}
				facts={listingFacts(product)}
				productSet={product.product_sets}
				stock_quantity={product.stock_quantity}
				bundle_component_ids={product.bundle_component_ids}
				isAdmin={!!$page.data?.isAdmin}
			/>
		{/each}
	</div>
{/snippet}

<!-- Hero: the headline, then two photo doors into the store -->
<section class="bg-brand-red text-white">
	<div class="mx-auto max-w-7xl px-4 pt-4 pb-6 sm:px-6 sm:pt-10 sm:pb-12 lg:px-8">
		<div>
			<h1 class="max-w-5xl text-[1.65rem] leading-[1.05] font-black uppercase sm:text-5xl">
				Washers, dryers and furniture for less in Lafayette
			</h1>
			<p class="mt-3 text-base sm:text-xl">
				Pick up free or get delivery from {minDelivery}.
			</p>
		</div>
		<div class="mt-5 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-5">
			{#each doors as door, i (door.title)}
				<a
					href={door.href}
					class="group flex flex-col overflow-hidden rounded-[var(--radius-xl)] bg-white text-brand-dark"
				>
					<div class="relative aspect-[4/5] overflow-hidden bg-brand-bg sm:aspect-[16/9]">
						{#if door.photo}
							<img
								src={imageUrl(door.photo, 1080)}
								srcset={imageSrcset(door.photo, 1600)}
								sizes="(min-width: 1280px) 600px, 50vw"
								alt=""
								class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
								fetchpriority={i === 0 ? 'high' : undefined}
							/>
						{/if}
						{#if door.from}
							<PriceTag
								price={door.from}
								from
								fromLabel={door.fromLabel}
								size="sm"
								class="absolute bottom-3 left-3 -rotate-2 sm:origin-bottom-left sm:scale-[1.6]"
							/>
						{/if}
					</div>
					<div class="flex flex-1 items-start justify-between gap-3 p-3 sm:items-center sm:p-5">
						<div>
							<h2 class="text-lg leading-tight font-extrabold sm:text-2xl">{door.title}</h2>
							<p class="mt-1 text-sm leading-snug text-brand-mid-text sm:text-base">{door.text}</p>
						</div>
						<span
							class="hidden min-h-11 shrink-0 items-center rounded-[var(--radius-md)] bg-brand-action px-5 font-bold text-white group-hover:bg-brand-action-hover sm:flex"
							>Shop</span
						>
					</div>
				</a>
			{/each}
		</div>
		<!-- The most searched-for items, on the first screen: half of phone
		     visitors never scroll as far as the fridges further down. -->
		<div class="mt-3 grid grid-cols-2 gap-3 sm:mt-5 sm:gap-5">
			{#each APPLIANCE_SHELVES as shelf (shelf.slug)}
				{@const from = data.shelfFrom?.[shelf.slug]}
				<a
					href="/shop/{shelf.slug}"
					class="flex min-h-14 items-center gap-2 rounded-[var(--radius-lg)] bg-white px-3 py-2 text-brand-dark hover:bg-brand-bg sm:gap-3 sm:px-5"
				>
					<CategoryIcon category={shelf.slug} class="h-6 w-6 shrink-0" />
					<span class="min-w-0 leading-tight">
						<span class="block font-extrabold sm:text-lg">{shelf.label}</span>
						{#if from}
							<span class="block text-sm text-brand-mid-text">From {formatPrice(from)}</span>
						{/if}
					</span>
				</a>
			{/each}
		</div>
	</div>
</section>

<div class="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:space-y-24 sm:px-6 sm:py-20 lg:px-8">
	{#if washerDryers.length > 0}
		<section aria-labelledby="washers-heading">
			<div class="flex flex-wrap items-end justify-between gap-x-6">
				<h2 id="washers-heading" class="text-3xl font-extrabold sm:text-4xl">
					Washers &amp; dryers in stock
				</h2>
				<a href="/shop/{WASHER_DRYER_SLUG}" class={more}>See all washers &amp; dryers</a>
			</div>
			{@render productGrid(washerDryers, 2, 'max-sm:[&>:nth-child(n+7)]:hidden')}
		</section>
	{/if}

	<!-- Fridges and stoves, among the most searched for. With none listed, point to the phone. -->
	{#if kitchen.length > 0}
		<section aria-labelledby="kitchen-heading">
			<div class="flex flex-wrap items-end justify-between gap-x-6">
				<h2 id="kitchen-heading" class="text-3xl font-extrabold sm:text-4xl">
					Fridges &amp; stoves in stock
				</h2>
				<div class="flex gap-x-5">
					<a href="/shop/refrigerators" class={more}>See all refrigerators</a>
					<a href="/shop/stoves" class={more}>See all stoves</a>
				</div>
			</div>
			{@render productGrid(kitchen, 0, 'max-sm:[&>:nth-child(n+7)]:hidden')}
		</section>
	{:else}
		<section
			class="flex flex-col gap-5 rounded-[var(--radius-xl)] bg-brand-bg p-6 sm:flex-row sm:items-center sm:justify-between sm:p-10"
			aria-labelledby="in-store-heading"
		>
			<div>
				<h2 id="in-store-heading" class="text-2xl font-extrabold sm:text-3xl">
					Need a fridge or a stove?
				</h2>
				<p class="mt-2 text-lg text-brand-mid-text">
					We sell both at the store. Call and we'll tell you what's in stock today.
				</p>
			</div>
			<Button href="tel:{STORE_PHONE_TEL}" size="lg" class="min-h-13 shrink-0 text-lg">
				Call {STORE_PHONE_DISPLAY}
			</Button>
		</section>
	{/if}

	{#if rooms.length > 0}
		<section aria-labelledby="rooms-heading">
			<h2 id="rooms-heading" class="text-3xl font-extrabold sm:text-4xl">Furnish a room</h2>
			<div class="mt-6 grid gap-4 sm:gap-6 md:grid-cols-2">
				{#each rooms as room (room.slug)}
					<a
						href={shopLink(room.slug)}
						class="group relative block aspect-[3/2] overflow-hidden rounded-[var(--radius-xl)] bg-brand-bg"
					>
						<img
							src={imageUrl(room.photo, 1080)}
							srcset={imageSrcset(room.photo, 1600)}
							sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
							alt=""
							loading="lazy"
							class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
						/>
						<span
							class="absolute bottom-4 left-4 flex min-h-12 items-center rounded-[var(--radius-md)] bg-white px-5 text-lg font-bold text-brand-dark group-hover:bg-brand-red group-hover:text-white"
							>Shop {room.title.toLowerCase()}</span
						>
					</a>
				{/each}
			</div>
		</section>
	{/if}

	{#if newArrivals.length > 0}
		<section aria-labelledby="arrivals-heading">
			<div class="flex flex-wrap items-end justify-between gap-x-6">
				<h2 id="arrivals-heading" class="text-3xl font-extrabold sm:text-4xl">New arrivals</h2>
				<a href="/shop" class={more}>Shop all</a>
			</div>
			{@render productGrid(newArrivals, 0, 'max-sm:[&>:nth-child(n+5)]:hidden')}
		</section>
	{/if}
</div>

<!-- Getting it home -->
<section class="bg-brand-bg" aria-labelledby="delivery-heading">
	<div
		class="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-16 lg:px-8"
	>
		<div>
			<h2 id="delivery-heading" class="text-3xl font-extrabold sm:text-4xl">
				What will delivery cost?
			</h2>
			<p class="mt-3 mb-5 max-w-md text-lg text-brand-mid-text">
				Type your ZIP code. We deliver up to {DELIVERY_LIMIT_MILES} miles from the store.
			</p>
			<DeliveryEstimate id="home-delivery-zip" />
			<a href="/delivery" class="{more} mt-3">Delivery and setup prices</a>
		</div>
		<dl class="divide-y divide-brand-light border-y border-brand-light">
			<div class="py-5">
				<dt class="text-lg font-bold">Pick up free</dt>
				<dd class="mt-1 text-brand-mid-text">At the store, {STORE_ADDRESS}.</dd>
			</div>
			<div class="py-5">
				<dt class="text-lg font-bold">Pay online, securely</dt>
				<dd class="mt-1 text-brand-mid-text">
					Checkout runs on Stripe. The store never sees your card details.
				</dd>
			</div>
			<div class="py-5">
				<dt class="text-lg font-bold">Know the policy</dt>
				<dd class="mt-1 text-brand-mid-text">{EXCHANGE_ONLY_LABEL}.</dd>
			</div>
		</dl>
	</div>
</section>

{#if quotes.length > 0}
	<section
		class="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8"
		aria-labelledby="quotes-heading"
	>
		<h2 id="quotes-heading" class="text-3xl font-extrabold sm:text-4xl">What customers say</h2>
		<div class="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
			{#each quotes as q (q.id)}
				<figure class="border-t-4 border-brand-red pt-5">
					<blockquote class="text-lg leading-relaxed">“{q.quote.trim()}”</blockquote>
					<figcaption class="mt-4 font-bold">{q.reviewer}</figcaption>
				</figure>
			{/each}
		</div>
	</section>
{/if}

<section
	id="visit-us"
	class="mx-auto max-w-7xl scroll-mt-24 px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8"
	aria-labelledby="visit-heading"
>
	<div
		class="overflow-hidden rounded-[var(--radius-xl)] bg-brand-bg lg:grid lg:grid-cols-[5fr_7fr]"
	>
		<div class="p-6 sm:p-10">
			<h2 id="visit-heading" class="text-3xl font-extrabold sm:text-4xl">Come see it in person</h2>
			<p class="mt-3 text-lg font-semibold"><StoreStatus /></p>
			<address class="mt-4 text-lg not-italic">{STORE_ADDRESS}</address>
			<div class="mt-5 flex flex-wrap gap-3">
				<Button
					href="https://maps.google.com/?q={mapQuery}"
					target="_blank"
					rel="noopener noreferrer"
					size="lg"
					class="min-h-12">Get directions</Button
				>
				<Button href="tel:{STORE_PHONE_TEL}" variant="outline" size="lg" class="min-h-12 bg-white"
					>Call {STORE_PHONE_DISPLAY}</Button
				>
			</div>
			<dl class="mt-8 max-w-sm divide-y divide-brand-light border-y border-brand-light">
				{#each STORE_HOURS as h (h.label)}
					<div
						class="flex justify-between gap-4 py-2.5 {today && h.days.includes(today)
							? 'font-bold'
							: ''}"
					>
						<dt>{h.label}</dt>
						<dd class="whitespace-nowrap">{h.display}</dd>
					</div>
				{/each}
			</dl>
			<HolidayHours />
		</div>
		<iframe
			title="Henry's Liquidation Store location"
			src="https://maps.google.com/maps?q=1355+Sagamore+Pkwy+N,+Lafayette,+IN+47904&output=embed"
			class="block h-80 w-full lg:h-full"
			style="border:0;"
			allowfullscreen
			loading="lazy"
			referrerpolicy="no-referrer-when-downgrade"
		></iframe>
	</div>
</section>
