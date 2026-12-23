<script>
	import { jsonLd } from '$lib/utils/jsonLd.js';
	// Self-hosted Inter (variable weight). The CSS only declares the font;
	// each language subset downloads on demand via unicode-range. The Latin
	// file is preloaded below since every page needs it.
	import '@fontsource-variable/inter/wght.css';
	import interLatinUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
	import './layout.css';
	import Navbar from '$lib/components/Navbar.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import AdminUndoToast from '$lib/components/admin/AdminUndoToast.svelte';
	import HolidayBanner from '$lib/components/seasonal/HolidayBanner.svelte';
	import { activeHoliday } from '$lib/constants/seasonal.js';
	import { injectAnalytics } from '@vercel/analytics/sveltekit';
	import { page } from '$app/stores';
	import { env } from '$env/dynamic/public';
	import { googleAdsConfig, sendCallClick, startGoogleAds } from '$lib/utils/googleAds.js';
	import {
		OPENING_HOURS_SPEC,
		holidayHoursStatus,
		specialHoursSpec
	} from '$lib/constants/hours.js';
	import { PUBLIC_CLARITY_PROJECT_ID } from '$env/static/public';

	injectAnalytics();

	let { children } = $props();

	// Admin is an internal tool, not a marketing page — the full storefront
	// footer (About Us blurb, contact info, etc.) is unnecessary scroll
	// length and noise there.
	let isAdminRoute = $derived($page.url.pathname.startsWith('/admin'));
	let showFooter = $derived(!isAdminRoute);

	// Christmas / New Year's theme — date-driven, storefront only.
	// Switch off or preview in $lib/constants/seasonal.js.
	const holiday = activeHoliday();
	let showHoliday = $derived(!!holiday && !isAdminRoute);

	// Microsoft Clarity (heatmaps, scrollmaps, session replay, rage-click
	// detection) — see the Design Signal Playbook. Public storefront only —
	// excludes /admin and /login, same posture as page_views tracking in
	// hooks.server.js — and inert until PUBLIC_CLARITY_PROJECT_ID is set.
	let showClarity = $derived(
		!isAdminRoute && $page.url.pathname !== '/login' && !!PUBLIC_CLARITY_PROJECT_ID
	);

	// Google Ads conversion tracking (see $lib/utils/googleAds.js). Same pages as
	// Clarity, and inert until PUBLIC_GOOGLE_ADS_ID is set.
	const googleAds = googleAdsConfig(env);
	let showGoogleAds = $derived(!isAdminRoute && $page.url.pathname !== '/login');
	$effect(() => {
		if (showGoogleAds) startGoogleAds(googleAds, window);
	});

	/** @param {MouseEvent} event */
	function handleClick(event) {
		if (showGoogleAds) sendCallClick(googleAds, window, event);
	}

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

<svelte:window onclick={handleClick} />

<svelte:head>
	<!-- Baseline fallback — routes with their own <svelte:head> override these per-field. -->
	<title>Henry's Liquidation Store | Furniture &amp; Appliances at Liquidation Prices</title>
	<meta
		name="description"
		content="Shop furniture and appliances at liquidation prices in Lafayette, IN."
	/>
	<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=4" />
	<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=4" />
	<link rel="icon" type="image/x-icon" href="/favicon.ico?v=4" />
	<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=4" />
	<link
		rel="apple-touch-icon-precomposed"
		sizes="180x180"
		href="/apple-touch-icon-precomposed.png?v=4"
	/>
	<link rel="shortcut icon" href="/favicon.ico?v=4" />
	<link rel="manifest" href="/manifest.json" />
	<link rel="preload" href={interLatinUrl} as="font" type="font/woff2" crossorigin="anonymous" />
	<meta name="theme-color" content="#2B2420" />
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
	<Navbar />
	<main class="flex-1">
		{@render children()}
	</main>
	{#if $page.data?.isAdmin}
		<AdminUndoToast />
	{/if}
	{#if showFooter}
		<Footer />
	{/if}
</div>
