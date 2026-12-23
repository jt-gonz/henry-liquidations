<script>
	import { page } from '$app/stores';
	import Button from '$lib/components/ui/Button.svelte';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';
	import { WASHER_DRYER_SLUG } from '$lib/constants/shop.js';

	let status = $derived($page.status);
	let isNotFound = $derived(status === 404);
</script>

<svelte:head>
	<title>{isNotFound ? 'Page Not Found' : 'Something Went Wrong'} | Henry's Liquidation Store</title
	>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center sm:px-6">
	<p class="text-sm font-semibold tracking-wide text-brand-brown-text uppercase">Error {status}</p>
	<h1 class="mt-3 text-3xl font-bold text-brand-dark sm:text-4xl">
		{isNotFound ? "We couldn't find that page" : 'Something went wrong'}
	</h1>
	<p class="mt-3 text-brand-mid-text">
		{isNotFound
			? "The page you're looking for doesn't exist or may have moved."
			: 'An unexpected error occurred. Please try again.'}
	</p>
	{#if isNotFound}
		<div class="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
			<Button href="/shop/{WASHER_DRYER_SLUG}" variant="primary" class="min-h-11"
				>Washers &amp; Dryers</Button
			>
			<Button href="/shop/bedrooms" variant="outline" class="min-h-11">Furniture</Button>
			<Button href="tel:{STORE_PHONE_TEL}" variant="outline" class="min-h-11"
				>Call {STORE_PHONE_DISPLAY}</Button
			>
		</div>
		<a
			href="/"
			class="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-brand-brown-text underline underline-offset-2"
			>Back to Home</a
		>
	{:else}
		<div class="mt-8 flex flex-col gap-3 sm:flex-row">
			<Button href="/" variant="primary" class="min-h-11">Back to Home</Button>
			<Button href="/shop" variant="outline" class="min-h-11">Browse Shop</Button>
		</div>
	{/if}
</div>
