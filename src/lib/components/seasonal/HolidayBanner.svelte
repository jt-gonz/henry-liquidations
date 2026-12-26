<!-- Seasonal announcement bar with a string of lights. Shown only while a
     holiday theme is active (see $lib/constants/seasonal.js). -->
<script>
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { newYearNumber } from '$lib/constants/seasonal.js';
	import { WASHER_DRYER_SLUG } from '$lib/constants/shop.js';

	/** @type {{ holiday: 'christmas' | 'newyear' }} */
	let { holiday } = $props();

	const year = newYearNumber();
	let storageKey = $derived(`holiday-banner-dismissed:${holiday}:${year}`);
	let dismissed = $state(false);

	onMount(() => {
		try {
			dismissed = localStorage.getItem(storageKey) === '1';
		} catch {
			// Storage blocked (private mode etc.) — just show the banner.
		}
	});

	function dismiss() {
		dismissed = true;
		try {
			localStorage.setItem(storageKey, '1');
		} catch {
			// ignore
		}
	}

	let copy = $derived(
		holiday === 'christmas'
			? {
					icon: '🎄',
					title: "Merry Christmas from Henry's!",
					body: 'Find something for every home this holiday season.',
					cta: 'Shop washers & dryers',
					href: resolve('/shop/[[category]]', { category: WASHER_DRYER_SLUG })
				}
			: {
					icon: '🎉',
					title: `Happy New Year from Henry's!`,
					body: `Start ${year} with a fresh look for less.`,
					cta: 'Shop new arrivals',
					href: resolve('/shop')
				}
	);

	// Hides an already dismissed banner before the first paint. onMount alone
	// drew it, then removed it, and the whole page jumped up.
	let hideScript = $derived(
		`<script>try{if(localStorage.getItem(${JSON.stringify(storageKey)})==='1')document.documentElement.dataset.bannerDismissed=''}catch(e){}</` +
			'script>'
	);

	const BULBS = 48;
</script>

<svelte:head>
	{@html hideScript}
</svelte:head>

{#if !dismissed}
	<div class="holiday-banner {holiday}" role="region" aria-label="Holiday announcement">
		<div
			class="mx-auto flex max-w-7xl items-center justify-center gap-2 px-10 py-2 text-center text-sm sm:gap-3 sm:px-12"
		>
			<span aria-hidden="true" class="text-base">{copy.icon}</span>
			<p class="leading-snug">
				<strong class="font-semibold">{copy.title}</strong>
				<span class="hidden sm:inline">{copy.body}</span>
				<a
					href={copy.href}
					class="ml-1 font-semibold whitespace-nowrap underline underline-offset-2"
					>{copy.cta}<span aria-hidden="true">&nbsp;→</span></a
				>
			</p>
			<span aria-hidden="true" class="hidden text-base sm:inline">{copy.icon}</span>
		</div>
		<button
			type="button"
			onclick={dismiss}
			aria-label="Dismiss holiday message"
			class="absolute top-1/2 right-1 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-full opacity-80 hover:opacity-100 sm:right-3"
		>
			<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
				<path
					d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z"
				/>
			</svg>
		</button>
	</div>
{/if}

<!-- String of lights between the banner and the navbar. -->
<div class="lights {holiday}" aria-hidden="true">
	{#each { length: BULBS }, i (i)}
		<span class="bulb" style="--i: {i}"></span>
	{/each}
</div>

<style>
	:global(html[data-banner-dismissed]) .holiday-banner {
		display: none;
	}
	.holiday-banner {
		position: relative;
		color: #fff;
	}
	.holiday-banner.christmas {
		background: linear-gradient(90deg, #7f1d1d, #9b2226 50%, #7f1d1d);
	}
	.holiday-banner.newyear {
		background: linear-gradient(90deg, #1c1714, #2b2420 50%, #1c1714);
		color: #f3dca0;
	}
	.holiday-banner a:hover {
		text-decoration-thickness: 2px;
	}

	.lights {
		display: flex;
		justify-content: space-between;
		overflow: hidden;
		height: 14px;
		padding: 0 6px;
		background: var(--color-brand-dark);
		/* the wire */
		background-image: linear-gradient(rgb(255 255 255 / 0.18), rgb(255 255 255 / 0.18));
		background-size: 100% 1px;
		background-position: 0 3px;
		background-repeat: no-repeat;
	}
	.bulb {
		flex: none;
		width: 7px;
		height: 10px;
		margin-top: 3px;
		border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%;
		background: var(--c);
		box-shadow: 0 0 6px 1px var(--c);
		animation: twinkle 2.4s ease-in-out infinite;
		animation-delay: calc(var(--i) * -0.37s);
	}
	/* Hide every other bulb on small screens so they don't crowd. */
	@media (max-width: 640px) {
		.bulb:nth-child(2n) {
			display: none;
		}
	}
	.christmas .bulb:nth-child(4n + 1) {
		--c: #ef4444;
	}
	.christmas .bulb:nth-child(4n + 2) {
		--c: #facc15;
	}
	.christmas .bulb:nth-child(4n + 3) {
		--c: #22c55e;
	}
	.christmas .bulb:nth-child(4n + 4) {
		--c: #60a5fa;
	}
	.newyear .bulb:nth-child(3n + 1) {
		--c: #fcd34d;
	}
	.newyear .bulb:nth-child(3n + 2) {
		--c: #f5f5f4;
	}
	.newyear .bulb:nth-child(3n + 3) {
		--c: #e0a458;
	}

	@keyframes twinkle {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.35;
			box-shadow: none;
		}
	}
</style>
