<script>
	import { jsonLd } from '#lib/utils/jsonLd.js';
	import ProductCard from '#lib/components/ProductCard.svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { imageUrl, imageSrcset } from '#lib/utils/image.js';
	import { DEFAULT_OG_IMAGE } from '#lib/constants/seo.js';
	import { EXCHANGE_ONLY_LABEL } from '#lib/constants/policy.js';
	import { conditionForCategory } from '#lib/constants/condition.js';
	import { STORE_HOURS } from '#lib/constants/hours.js';
	import { WASHER_DRYER_SLUG } from '#lib/constants/shop.js';
	import HolidayHours from '#lib/components/seasonal/HolidayHours.svelte';
	import { page } from '$app/state';
	import { hiddenProductIds } from '#lib/stores/adminUndo.js';

	let { data } = $props();
	let quotes = $derived(/** @type {any[]} */ (data.quotes) ?? []);
	let newArrivals = $derived(
		/** @type {any[]} */ ((data.newArrivals) ?? []).filter((p) => !$hiddenProductIds.has(p.id))
	);
	let washerDryers = $derived(
		/** @type {any[]} */ ((data.washerDryers) ?? []).filter((p) => !$hiddenProductIds.has(p.id))
	);

	// Hero collage pulls real inventory photos instead of stock photography —
	// only arrivals that actually have an image are eligible.
	let heroProducts = $derived(newArrivals.filter((p) => p.image_url?.[0]).slice(0, 3));

	let categories = $derived(
		/** @type {{ value: string, slug: string, label: string }[]} */ (data.categories) ?? []
	);
	let canonicalUrl = $derived(/** @type {any} */ (data).canonicalUrl ?? '');
	let ogImage = $derived(page.url.origin + DEFAULT_OG_IMAGE);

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
	let currentSlide = $state(0);
	// TODO(owner): the "up to 70% off" claim is parked (removed everywhere) until
	// the owner verifies pricing.
	const pageTitle = "Henry's Liquidation Store | Furniture & Appliances at Liquidation Prices";
	const pageDescription =
		'Shop furniture and appliances, including washers and dryers, at liquidation prices in Lafayette, IN. New arrivals daily.';

	function nextSlide() {
		if (quotes.length === 0) return;
		currentSlide = (currentSlide + 1) % quotes.length;
	}

	function prevSlide() {
		if (quotes.length === 0) return;
		currentSlide = (currentSlide - 1 + quotes.length) % quotes.length;
	}

	// Auto-advance only when the visitor has not asked for reduced motion and
	// has not paused it, hovered or focused the carousel (WCAG 2.2.2).
	let userPaused = $state(false);
	let interacting = $state(false);
	let reducedMotion = $state(false);
	let autoPlaying = $derived(quotes.length > 1 && !userPaused && !interacting && !reducedMotion);

	$effect(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion = mq.matches;
		const onChange = (/** @type {MediaQueryListEvent} */ e) => (reducedMotion = e.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

	$effect(() => {
		if (!autoPlaying) return;
		const id = setInterval(nextSlide, 5000);
		return () => clearInterval(id);
	});
</script>

<!-- Home Page: Landing / welcome page -->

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

<div class="relative isolate overflow-hidden">
	<!-- Hero Section -->
	<div class="mx-auto max-w-7xl px-6 pt-2 pb-16 sm:pb-28 lg:flex lg:px-8 lg:py-20">
		<div class="mx-auto max-w-2xl lg:mx-0 lg:max-w-xl lg:flex-shrink-0 lg:pt-8">
			<div class="mt-4 sm:mt-16 lg:mt-16">
				<a
					href="#visit-us"
					class="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-mid/10 px-3 py-1 text-sm leading-6 font-semibold whitespace-nowrap text-brand-mid-text ring-1 ring-brand-mid/10 ring-inset sm:px-4 sm:text-base"
				>
					<svg class="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
						<path
							fill-rule="evenodd"
							d="M9.69 18.933l.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 00.281-.14c.186-.096.446-.24.757-.433.62-.387 1.445-.966 2.274-1.765C15.302 15.088 17 12.843 17 10a7 7 0 10-14 0c0 2.843 1.698 5.088 3.354 6.585a13.731 13.731 0 002.274 1.765 11.842 11.842 0 00.757.433 5.741 5.741 0 00.281.14l.018.008.006.003zM10 11.25a1.25 1.25 0 100-2.5 1.25 1.25 0 000 2.5z"
							clip-rule="evenodd"
						></path>
					</svg>
					<span>Lafayette, IN · Visit our store</span>
				</a>
			</div>
			<h1 class="mt-3 text-4xl font-bold tracking-tight text-brand-dark sm:mt-5 sm:text-6xl">
				Furniture &amp; Appliances.<br />Liquidation Prices.
			</h1>
			<p class="mt-4 text-lg leading-7 text-gray-600 sm:mt-6 sm:leading-8">
				New furniture and used appliances, sourced from liquidation so you pay less. Shop online or
				stop by our Lafayette showroom.
			</p>
			<div class="mt-6 flex flex-wrap items-center gap-x-3 gap-y-3 sm:mt-10 sm:gap-x-6 sm:gap-y-4">
				<Button
					href="/shop/{WASHER_DRYER_SLUG}"
					pill
					size="lg"
					class="min-h-11 !px-4 !text-sm sm:!px-5 sm:!text-base">Shop washers &amp; dryers</Button
				>
				<Button
					href={categories.some((c) => c.slug === 'bedrooms') ? '/shop/bedrooms' : '/shop'}
					pill
					size="lg"
					variant="outline"
					class="min-h-11 !px-4 !text-sm sm:!px-5 sm:!text-base">Shop furniture</Button
				>
			</div>
			<a
				href="tel:+17659772492"
				class="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-brown-text underline underline-offset-2 hover:text-brand-dark"
				>Call (765) 977-2492</a
			>
		</div>
		{#if heroProducts.length > 0}
			<div
				class="relative mx-auto mt-10 w-full max-w-md sm:mt-24 lg:mt-0 lg:ml-10 lg:max-w-lg xl:ml-20"
			>
				<!-- Real inventory, not stock photography — a small catalog-style collage of current new arrivals -->
				<a
					href="/product/{heroProducts[0].slug}"
					class="group relative block aspect-[4/3] overflow-hidden rounded-[var(--radius-xl)] bg-brand-dark/5 shadow-card-hover ring-1 ring-brand-dark/10"
				>
					<img
						src={imageUrl(heroProducts[0].image_url?.[0], 1080)}
						srcset={imageSrcset(heroProducts[0].image_url?.[0], 1080)}
						sizes="(min-width: 1024px) 512px, 448px"
						alt={heroProducts[0].name}
						class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
						fetchpriority="high"
					/>
					<span
						class="absolute top-3 left-3 rounded-full bg-white/95 px-3 py-1 text-sm font-semibold text-brand-brown-text shadow-sm"
					>
						${Number(heroProducts[0].price).toFixed(2)}
					</span>
				</a>

				{#if heroProducts[1]}
					<a
						href="/product/{heroProducts[1].slug}"
						class="group absolute -bottom-8 -left-2 block aspect-square w-28 overflow-hidden rounded-[var(--radius-lg)] bg-brand-dark/5 shadow-card-hover ring-4 ring-brand-bg sm:-left-6 sm:w-36"
					>
						<img
							src={imageUrl(heroProducts[1].image_url?.[0], 384)}
							srcset={imageSrcset(heroProducts[1].image_url?.[0], 384)}
							sizes="(min-width: 640px) 144px, 112px"
							alt={heroProducts[1].name}
							class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
						/>
					</a>
				{/if}

				{#if heroProducts[2]}
					<a
						href="/product/{heroProducts[2].slug}"
						class="group absolute -top-8 -right-6 hidden aspect-square w-32 overflow-hidden rounded-[var(--radius-lg)] bg-brand-dark/5 shadow-card-hover ring-4 ring-brand-bg sm:block sm:w-40"
					>
						<img
							src={imageUrl(heroProducts[2].image_url?.[0], 384)}
							srcset={imageSrcset(heroProducts[2].image_url?.[0], 384)}
							sizes="160px"
							alt={heroProducts[2].name}
							class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
						/>
					</a>
				{/if}
			</div>
		{/if}
	</div>

	{#if washerDryers.length > 0}
		<section
			class="mx-auto max-w-7xl px-6 pb-16 sm:pb-20 lg:px-8"
			aria-labelledby="washers-heading"
		>
			<h2
				id="washers-heading"
				class="text-3xl font-bold tracking-tight text-brand-dark sm:text-4xl"
			>
				Washers &amp; Dryers
			</h2>

			<div class="mt-6 grid grid-cols-2 gap-4 sm:mt-8 sm:gap-6 lg:grid-cols-4">
				{#each washerDryers as product, i (product.id)}
					<ProductCard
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
						priority={i < 2}
						condition={conditionForCategory(product.category)?.label === 'Used' ? 'Used' : null}
						productSet={product.product_sets}
						stock_quantity={product.stock_quantity}
						bundle_component_ids={product.bundle_component_ids}
						isAdmin={!!page.data?.isAdmin}
					/>
				{/each}
			</div>
			<a
				href="/shop/{WASHER_DRYER_SLUG}"
				class="mt-6 block py-3 text-center text-sm font-bold text-brand-brown-text transition-colors hover:text-brand-dark"
				>See all washers &amp; dryers →</a
			>
		</section>
	{/if}

	<!-- New Arrivals -->
	{#if newArrivals.length > 0}
		<section class="mx-auto max-w-7xl px-6 pb-20 lg:px-8">
			<div class="flex items-end justify-between gap-4">
				<div>
					<p class="text-base leading-7 font-semibold text-brand-brown-text">Fresh Stock</p>
					<h2 class="mt-2 text-3xl font-bold tracking-tight text-brand-dark sm:text-4xl">
						New Arrivals
					</h2>
				</div>
				<a
					href="/shop"
					class="hidden shrink-0 py-2 text-sm font-bold text-brand-brown-text transition-colors hover:text-brand-dark sm:block"
					>Shop All →</a
				>
			</div>
			<div class="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
				{#each newArrivals as product, i (product.id)}
					<!-- Condition chip only when it adds information (Used). New furniture already gets the card's "New" arrival badge; NewCondition stays in product JSON-LD. -->
					<ProductCard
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
						condition={conditionForCategory(product.category)?.label === 'Used' ? 'Used' : null}
						productSet={product.product_sets}
						stock_quantity={product.stock_quantity}
						bundle_component_ids={product.bundle_component_ids}
						isAdmin={!!page.data?.isAdmin}
					/>
				{/each}
			</div>
			<a
				href="/shop"
				class="mt-6 block py-3 text-center text-sm font-bold text-brand-brown-text transition-colors hover:text-brand-dark sm:hidden"
				>Shop All →</a
			>
		</section>
	{/if}

	<!-- Shop by category -->
	<section class="bg-brand-accent/10 py-12 sm:py-20" aria-labelledby="categories-heading">
		<div class="mx-auto max-w-7xl px-6 lg:px-8">
			<p class="text-base leading-7 font-semibold text-brand-brown-text">Browse the store</p>
			<h2
				id="categories-heading"
				class="mt-2 text-3xl font-bold tracking-tight text-brand-dark sm:text-4xl"
			>
				Shop by Category
			</h2>

			<ul class="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
				<li>
					<a
						href="/shop/{WASHER_DRYER_SLUG}"
						class="group flex min-h-24 flex-col justify-end gap-2.5 rounded-[var(--radius-xl)] bg-brand-bg p-3 shadow-card ring-1 ring-brand-light transition-all hover:shadow-card-hover hover:ring-brand-brown/30 sm:p-5"
					>
						<CategoryIcon
							category={WASHER_DRYER_SLUG}
							class="h-6 w-6 shrink-0 text-brand-brown-text transition-colors group-hover:text-brand-brown sm:h-7 sm:w-7"
						/>
						<span class="flex items-end justify-between gap-1">
							<span
								class="min-w-0 text-sm font-bold text-brand-dark group-hover:text-brand-brown-text sm:text-base"
								>Washers &amp; Dryers</span
							>
							<span aria-hidden="true" class="shrink-0 text-brand-brown-text">→</span>
						</span>
					</a>
				</li>
				{#each categories as category (category.slug)}
					<li>
						<a
							href="/shop/{category.slug}"
							class="group flex min-h-24 flex-col justify-end gap-2.5 rounded-[var(--radius-xl)] bg-brand-bg p-3 shadow-card ring-1 ring-brand-light transition-all hover:shadow-card-hover hover:ring-brand-brown/30 sm:p-5"
						>
							<CategoryIcon
								category={category.value}
								class="h-6 w-6 shrink-0 text-brand-brown-text transition-colors group-hover:text-brand-brown sm:h-7 sm:w-7"
							/>
							<span class="flex items-end justify-between gap-1">
								<span
									class="min-w-0 text-sm font-bold text-brand-dark group-hover:text-brand-brown-text sm:text-base"
									>{category.label}</span
								>
								<span aria-hidden="true" class="shrink-0 text-brand-brown-text">→</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</div>
	</section>

	<!-- Value Propositions -->
	<section id="features" class="mx-auto mt-12 max-w-7xl px-6 pb-20 lg:px-8">
		<div
			class="overflow-hidden rounded-[var(--radius-xl)] bg-brand-dark shadow-card-hover lg:grid lg:grid-cols-5"
		>
			<div class="flex flex-col justify-center gap-3 p-10 lg:col-span-2 lg:p-14">
				<p class="text-sm leading-6 font-semibold text-brand-light/70">Why shop liquidation</p>
				<h2 class="text-4xl font-bold tracking-tight text-white sm:text-5xl">
					Big savings on <span class="text-brand-brown">liquidation</span> stock
				</h2>
				<!-- TODO(owner): numeric discount claim removed; parked until pricing is verified. -->
				<p class="mt-2 text-base leading-7 text-brand-light/80">
					Overstock and liquidation stock, passed on to you at liquidation prices.
				</p>
			</div>
			<dl
				class="divide-y divide-brand-light bg-brand-bg lg:col-span-3 lg:grid lg:grid-cols-3 lg:divide-x lg:divide-y-0"
			>
				<div class="flex flex-col gap-2 p-8">
					<dt class="text-sm font-semibold text-brand-dark">New furniture, used appliances</dt>
					<dd class="text-sm leading-6 text-gray-600">
						Furniture is sold new and appliances are sold used. Check each listing for details.
					</dd>
				</div>
				<div class="flex flex-col gap-2 p-8">
					<dt class="text-sm font-semibold text-brand-dark">Sales policy</dt>
					<!-- TODO(owner): confirm the exchange/warranty wording (see $lib/constants/policy.js)
					     and link to a real policy page once one exists. No warranty is promised. -->
					<dd class="text-sm leading-6 text-gray-600">
						{EXCHANGE_ONLY_LABEL}.
					</dd>
				</div>
				<div class="flex flex-col gap-2 p-8">
					<dt class="text-sm font-semibold text-brand-dark">Secure checkout</dt>
					<dd class="text-sm leading-6 text-gray-600">
						Every transaction is encrypted and processed securely by Stripe.
					</dd>
				</div>
			</dl>
		</div>
	</section>

	<!-- Visit Us / Contact Section -->
	<section id="visit-us" class="mx-auto max-w-7xl px-6 pb-20 lg:px-8">
		<div class="mx-auto max-w-2xl lg:text-center">
			<p class="text-base leading-7 font-semibold text-brand-mid-text">Find Us</p>
			<h2 class="mt-2 text-3xl font-bold tracking-tight text-brand-dark sm:text-4xl">
				Visit Our Showroom
			</h2>
			<p class="mt-6 text-lg leading-7 text-gray-600 sm:leading-8">
				Come see our furniture and appliances in person.
			</p>
		</div>

		<div class="mx-auto mt-12 max-w-5xl lg:flex lg:gap-12">
			<!-- Contact info -->
			<div class="flex flex-col justify-center gap-6 lg:w-64 lg:flex-shrink-0">
				<!-- Phone (highlighted) -->
				<div class="rounded-2xl bg-brand-dark px-6 py-5 text-center shadow-lg">
					<p class="text-xs font-semibold tracking-widest text-brand-light uppercase">Call Us</p>
					<a
						href="tel:+17659772492"
						class="mt-2 block text-3xl font-bold tracking-tight text-white transition-colors hover:text-brand-light"
					>
						(765) 977-2492
					</a>
					<p class="mt-1 text-xs text-brand-light">Tap to call</p>
				</div>

				<!-- Hours (confirmed from the Google listing; see $lib/constants/hours.js) -->
				<div class="rounded-2xl bg-brand-bg px-6 py-5 ring-1 ring-brand-light">
					<p class="text-xs font-semibold tracking-widest text-brand-mid-text uppercase">Hours</p>
					<!-- Each entry stacks the day range over its time so every row reads the same way;
					     the long day ranges do not fit beside their times in this narrow column. -->
					<dl class="mt-2 space-y-2 text-sm leading-6">
						{#each STORE_HOURS as h (h.label)}
							<div>
								<dt class="text-gray-600">{h.label}</dt>
								<dd class="font-semibold whitespace-nowrap text-brand-dark">{h.display}</dd>
							</div>
						{/each}
					</dl>
					<HolidayHours />
				</div>

				<!-- Address -->
				<div class="rounded-2xl bg-brand-bg px-6 py-5 ring-1 ring-brand-light">
					<p class="text-xs font-semibold tracking-widest text-brand-mid-text uppercase">Address</p>
					<address class="mt-2 not-italic">
						<p class="text-base font-semibold text-brand-dark">Henry's Liquidation Store</p>
						<p class="mt-1 text-sm leading-6 text-gray-600">
							1355 Sagamore Pkwy N<br />
							Lafayette, IN 47904
						</p>
					</address>
					<a
						href="https://maps.google.com/?q=1355+Sagamore+Pkwy+N,+Lafayette,+IN+47904"
						target="_blank"
						rel="noopener noreferrer"
						class="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-mid-text transition-colors hover:text-brand-dark"
					>
						Get directions
						<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
							<path
								fill-rule="evenodd"
								d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0112.75 17h-8.5A2.25 2.25 0 012 14.75v-8.5A2.25 2.25 0 014.25 4h5a.75.75 0 010 1.5h-5z"
								clip-rule="evenodd"
							></path>
							<path
								fill-rule="evenodd"
								d="M6.194 12.753a.75.75 0 001.06.053L16.5 4.44v2.81a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.553l-9.056 8.194a.75.75 0 00-.053 1.06z"
								clip-rule="evenodd"
							></path>
						</svg>
					</a>
				</div>
			</div>

			<!-- Map embed -->
			<div
				class="mt-8 flex flex-1 flex-col overflow-hidden rounded-2xl shadow-lg ring-1 ring-brand-light lg:mt-0"
			>
				<!-- The map grows to the height of the contact column on desktop, so the card
				     has no empty space under it; 360px is its height on mobile. -->
				<iframe
					title="Henry's Liquidation Store location"
					src="https://maps.google.com/maps?q=1355+Sagamore+Pkwy+N,+Lafayette,+IN+47904&output=embed"
					class="block min-h-[360px] w-full flex-1"
					style="border:0;"
					allowfullscreen
					loading="lazy"
					referrerpolicy="no-referrer-when-downgrade"
				></iframe>
			</div>
		</div>
	</section>

	<!-- Customer Quotes / Testimonials Slider -->
	{#if quotes.length > 0}
		<section
			class="mx-auto max-w-7xl px-6 pb-24 lg:px-8"
			aria-roledescription="carousel"
			aria-label="Customer reviews"
		>
			<div class="mx-auto max-w-2xl lg:text-center">
				<p class="text-base leading-7 font-semibold text-brand-mid-text">Testimonials</p>
				<h2 class="mt-2 text-3xl font-bold tracking-tight text-brand-dark sm:text-4xl">
					What Our Customers Say
				</h2>
			</div>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="relative mx-auto mt-16 max-w-2xl"
				onmouseenter={() => (interacting = true)}
				onmouseleave={() => (interacting = false)}
				onfocusin={() => (interacting = true)}
				onfocusout={() => (interacting = false)}
			>
				<!-- Slide Container -->
				<div
					class="flex min-h-[320px] flex-col justify-center overflow-hidden rounded-2xl bg-brand-bg px-6 py-8 ring-1 ring-brand-light sm:px-16 sm:py-12"
					aria-live={autoPlaying ? 'off' : 'polite'}
					aria-atomic="true"
				>
					{#each quotes as q, i (q.id)}
						{#if i === currentSlide}
							<div
								class="animate-fade-in flex flex-col items-center"
								role="group"
								aria-roledescription="slide"
								aria-label="{i + 1} of {quotes.length}"
							>
								<div class="mb-4 text-4xl leading-none font-bold text-brand-dark">"</div>
								<blockquote class="text-center">
									<p class="text-lg leading-7 text-gray-600 italic sm:leading-8">"{q.quote}"</p>
								</blockquote>
								<div class="mt-6 flex items-center justify-center gap-x-3">
									<div
										class="flex h-10 w-10 items-center justify-center rounded-full bg-brand-dark text-sm font-bold text-white"
									>
										{q.reviewer.charAt(0).toUpperCase()}
									</div>
									<div class="text-sm font-semibold text-brand-dark">{q.reviewer}</div>
								</div>
							</div>
						{/if}
					{/each}
				</div>

				<!-- Navigation Arrows -->
				{#if quotes.length > 1}
					<button
						onclick={prevSlide}
						class="absolute top-1/2 left-1 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-brand-mid-text shadow-md ring-1 ring-brand-light transition-colors hover:text-brand-dark sm:flex"
						aria-label="Previous quote"
					>
						<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"
							><path
								fill-rule="evenodd"
								d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z"
								clip-rule="evenodd"
							></path>
						</svg>
					</button>
					<button
						onclick={nextSlide}
						class="absolute top-1/2 right-1 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-brand-mid-text shadow-md ring-1 ring-brand-light transition-colors hover:text-brand-dark sm:flex"
						aria-label="Next quote"
					>
						<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"
							><path
								fill-rule="evenodd"
								d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
								clip-rule="evenodd"
							></path>
						</svg>
					</button>
				{/if}

				<!-- Dots + pause control: 44px hit areas around small visual dots -->
				{#if quotes.length > 1}
					<div class="mt-4 flex flex-wrap items-center justify-center gap-1">
						<!-- Below sm the arrows sit in this row so they do not squeeze the quote -->
						<button
							type="button"
							onclick={prevSlide}
							class="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-mid-text shadow-md ring-1 ring-brand-light transition-colors hover:text-brand-dark sm:hidden"
							aria-label="Previous quote"
						>
							<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"
								><path
									fill-rule="evenodd"
									d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z"
									clip-rule="evenodd"
								></path>
							</svg>
						</button>
						{#each quotes as _, i}
							<button
								type="button"
								onclick={() => {
									currentSlide = i;
								}}
								class="group flex h-11 w-11 items-center justify-center"
								aria-label="Go to quote {i + 1}"
								aria-current={i === currentSlide ? 'true' : undefined}
							>
								<span
									class="h-2 rounded-full transition-all {i === currentSlide
										? 'w-6 bg-brand-dark'
										: 'w-2 bg-brand-mid group-hover:bg-brand-dark'}"
								></span>
							</button>
						{/each}
						<button
							type="button"
							onclick={nextSlide}
							class="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-mid-text shadow-md ring-1 ring-brand-light transition-colors hover:text-brand-dark sm:hidden"
							aria-label="Next quote"
						>
							<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"
								><path
									fill-rule="evenodd"
									d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
									clip-rule="evenodd"
								></path>
							</svg>
						</button>
						{#if !reducedMotion}
							<button
								type="button"
								onclick={() => (userPaused = !userPaused)}
								class="ml-2 flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-xs font-semibold text-brand-mid-text hover:text-brand-dark"
							>
								{userPaused ? 'Play' : 'Pause'}
								<span class="sr-only"> automatic quote rotation</span>
							</button>
						{/if}
					</div>
				{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	@keyframes fade-in {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
	.animate-fade-in {
		animation: fade-in 0.3s ease-out;
	}
	@media (prefers-reduced-motion: reduce) {
		.animate-fade-in {
			animation: none;
		}
	}
</style>
