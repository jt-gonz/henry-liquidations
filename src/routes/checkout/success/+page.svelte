<!-- Checkout Success Page -->
<script>
	import { onMount } from 'svelte';
	import { clearCart } from '$lib/stores/cart.js';
	import { track } from '@vercel/analytics';
	import { env } from '$env/dynamic/public';
	import { googleAdsConfig, sendPurchase } from '$lib/utils/googleAds.js';
	import Button from '$lib/components/ui/Button.svelte';
	import { STORE_ADDRESS, STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';
	import { STORE_HOURS } from '$lib/constants/hours.js';

	let { data } = $props();

	onMount(() => {
		sendPurchase(googleAdsConfig(env), window, data.purchase);
		// Track successful purchase
		track('purchase_completed', {
			timestamp: new Date().toISOString()
		});
		clearCart();
	});
</script>

<svelte:head>
	<title>Order Confirmed | Henry's Liquidation Store</title>
	<meta name="robots" content="noindex, follow" />
</svelte:head>

<div class="mx-auto max-w-xl px-4 py-24 text-center">
	<div
		class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-accent/10 ring-1 ring-brand-accent/20"
	>
		<svg class="h-8 w-8 text-brand-accent" viewBox="0 0 20 20" fill="currentColor">
			<path
				fill-rule="evenodd"
				d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
				clip-rule="evenodd"
			/>
		</svg>
	</div>
	<h1 class="mt-6 text-3xl font-bold text-brand-dark">Thank you for your purchase!</h1>
	<p class="mt-4 text-lg text-brand-mid-text">Your order has been placed.</p>

	<div class="mt-8 rounded-lg border border-brand-light p-4 text-left text-brand-mid-text">
		<h2 class="text-lg font-bold text-brand-dark">What happens next</h2>
		<h3 class="mt-3 font-semibold text-brand-dark">If you chose delivery</h3>
		<p class="mt-1">Our local team will contact you to schedule a drop-off time.</p>
		<h3 class="mt-3 font-semibold text-brand-dark">If you chose pickup</h3>
		<p class="mt-1">
			Please call before you come so we can have your order ready. Bring a valid photo ID.
		</p>
	</div>

	<div class="mt-6 text-sm text-brand-mid-text">
		<p class="font-semibold text-brand-dark">{STORE_ADDRESS}</p>
		<ul class="mt-1">
			{#each STORE_HOURS as h (h.label)}
				<li>{h.label}: {h.display}</li>
			{/each}
		</ul>
		<a
			href="tel:{STORE_PHONE_TEL}"
			class="inline-flex min-h-11 items-center text-base font-semibold text-brand-brown-text underline"
			>Call {STORE_PHONE_DISPLAY}</a
		>
	</div>
	<Button href="/" size="lg" pill class="mt-8">Continue Shopping</Button>
</div>
