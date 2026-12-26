<script>
	import { jsonLd } from '$lib/utils/jsonLd.js';
	import { STORE_EMAIL } from '$lib/constants/delivery.js';
	// Self-hosted Archivo (variable weight and width). The CSS only declares the font;
	// each language subset downloads on demand via unicode-range. The Latin
	// file is preloaded below since every page needs it.
	import '@fontsource-variable/archivo/wdth.css';
	import fontLatinUrl from '@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url';
	import './layout.css';
	import Navbar from '$lib/components/Navbar.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import ChatWidget from '$lib/components/chat/ChatWidget.svelte';
	import AdminUndoToast from '$lib/components/admin/AdminUndoToast.svelte';
	import HolidayBanner from '$lib/components/seasonal/HolidayBanner.svelte';
	import { activeHoliday } from '$lib/constants/seasonal.js';
	import { injectAnalytics } from '@vercel/analytics/sveltekit';
	import { page } from '$app/stores';
	import { afterNavigate } from '$app/navigation';
	import { trackAd } from '$lib/ads.js';
	import {
		OPENING_HOURS_SPEC,
		holidayHoursStatus,
		specialHoursSpec
	} from '$lib/constants/hours.js';
	import { PUBLIC_CLARITY_PROJECT_ID } from '$env/static/public';

	// The address of a private photo link is its password, so it never goes to
	// analytics or Clarity, and the page shows none of the storefront around it.
	/** @param {string} pathname */
	const isPhotoLink = (pathname) => pathname.startsWith('/add-photos');

	injectAnalytics({
		beforeSend: (event) => (isPhotoLink(new URL(event.url).pathname) ? null : event)
	});

	let { children } = $props();

	// Google Ads and Meta Pixel page views. Off until their ids are set, and
	// never on private pages (see $lib/ads.js).
	afterNavigate(() => trackAd((ads) => ads.pageView()));

	// Admin is an internal tool, not a marketing page — the full storefront
	// footer (About Us blurb, contact info, etc.) is unnecessary scroll
	// length and noise there.
	let isAdminRoute = $derived($page.url.pathname.startsWith('/admin'));
	let isPhotoRoute = $derived(isPhotoLink($page.url.pathname));
	let showFooter = $derived(!isAdminRoute && !isPhotoRoute);

	// Customers only: not on the admin, sign-in or photo pages.
	let showChat = $derived(
		!!$page.data?.chatEnabled && !isAdminRoute && !isPhotoRoute && $page.url.pathname !== '/login'
	);

	// Christmas / New Year's theme — date-driven, storefront only.
	// Switch off or preview in $lib/constants/seasonal.js.
	const holiday = activeHoliday();
	let showHoliday = $derived(!!holiday && !isAdminRoute && !isPhotoRoute);

	// Microsoft Clarity (heatmaps, scrollmaps, session replay, rage-click
	// detection) — see the Design Signal Playbook. Public storefront only —
	// excludes /admin and /login, same posture as page_views tracking in
	// hooks.server.js — and inert until PUBLIC_CLARITY_PROJECT_ID is set.
	let showClarity = $derived(
		!isAdminRoute && !isPhotoRoute && $page.url.pathname !== '/login' && !!PUBLIC_CLARITY_PROJECT_ID
	);

	const specialHours = specialHoursSpec(holidayHoursStatus().upcoming);

	// Sitewide LocalBusiness structured data — NAP matches Footer.svelte.
	let localBusinessJsonLd = $derived(
		jsonLd({
			'@context': 'https://schema.org',
			'@type': 'FurnitureStore',
			name: "Henry's Liquidation Store",
			url: $page.url.origin + '/',
			logo: $page.url.origin + '/icon-512.png',
			image: $page.url.origin + '/icon-512.png',
			telephone: '+1-765-977-2492',
			email: STORE_EMAIL,
			priceRange: '$$',
			address: {
				'@type': 'PostalAddress',
				streetAddress: '1355 Sagamore Pkwy N',
				addressLocality: 'Lafayette',
				addressRegion: 'IN',
				postalCode: '47904',
				addressCountry: 'US'
			},
			openingHoursSpecification: OPENING_HOURS_SPEC,
			specialOpeningHoursSpecification: specialHours.length ? specialHours : undefined
		})
	);
</script>

<svelte:head>
	<!-- Baseline fallback — routes with their own <svelte:head> override these per-field. -->
	<title>Henry's Liquidation Store | Furniture &amp; Appliances at Liquidation Prices</title>
	<meta
		name="description"
		content="Shop furniture and appliances at liquidation prices in Lafayette, IN."
	/>
	<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=4" />
	<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=4" />
	<!-- Google asks for an icon larger than 48px for search results and ads. -->
	<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png" />
	<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
	<link rel="icon" type="image/x-icon" href="/favicon.ico?v=4" />
	<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=4" />
	<link
		rel="apple-touch-icon-precomposed"
		sizes="180x180"
		href="/apple-touch-icon-precomposed.png?v=4"
	/>
	<link rel="shortcut icon" href="/favicon.ico?v=4" />
	<link rel="manifest" href="/manifest.json" />
	<link rel="preload" href={fontLatinUrl} as="font" type="font/woff2" crossorigin="anonymous" />
	<meta name="theme-color" content="#FFFFFF" />
	{@html `<script type="application/ld+json">${localBusinessJsonLd}</script>`}
	{#if showClarity}
		{@html `<script type="text/javascript">
			(function(c,l,a,r,i,t,y){
				c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
				t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
				y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
			})(window, document, "clarity", "script", "${PUBLIC_CLARITY_PROJECT_ID}");
		</script>`}
	{/if}
</svelte:head>

<div class="flex min-h-screen flex-col">
	{#if showHoliday && holiday}
		<HolidayBanner {holiday} />
	{/if}
	{#if !isPhotoRoute}
		<Navbar />
	{/if}
	<main id="main" class="flex-1">
		{@render children()}
	</main>
	{#if $page.data?.isAdmin}
		<AdminUndoToast />
	{/if}
	{#if showFooter}
		<Footer />
	{/if}
	{#if showChat}
		<ChatWidget />
	{/if}
</div>
