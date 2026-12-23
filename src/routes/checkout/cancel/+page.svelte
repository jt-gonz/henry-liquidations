<!-- Checkout Cancel Page -->
<script>
	import { onMount } from 'svelte';
	import { track } from '@vercel/analytics';
	import Button from '#lib/components/ui/Button.svelte';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '#lib/constants/delivery.js';

	onMount(() => {
		// Track checkout cancellation
		track('checkout_cancelled', {
			timestamp: new Date().toISOString()
		});
	});
</script>

<svelte:head>
	<title>Checkout Not Finished | Henry's Liquidation Store</title>
	<meta name="robots" content="noindex, follow" />
</svelte:head>

<div class="mx-auto max-w-xl px-4 py-24 text-center">
	<div
		class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-light/50 ring-1 ring-brand-light"
	>
		<svg class="h-8 w-8 text-brand-mid-text" viewBox="0 0 20 20" fill="currentColor">
			<path
				d="M3 1a1 1 0 000 2h1.22l.305 1.222.01.042 1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"
			/>
		</svg>
	</div>
	<h1 class="mt-6 text-3xl font-bold text-brand-dark">You have not been charged</h1>
	<p class="mt-4 text-lg text-brand-mid-text">
		Your cart is saved, so you can pick up where you left off.
	</p>
	<div class="mt-10 flex flex-col items-center gap-3">
		<Button href="/cart" size="lg" pill class="min-h-11">Return to cart</Button>
		<Button href="tel:{STORE_PHONE_TEL}" variant="outline" size="lg" pill class="min-h-11">
			Call {STORE_PHONE_DISPLAY}
		</Button>
	</div>
</div>
