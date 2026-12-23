<!-- Pickup and delivery facts shown under Add to Cart, with a ZIP fee check. -->
<script>
	import { onMount } from 'svelte';
	import {
		DELIVERY_LIMIT_MILES,
		DELIVERY_TIERS,
		STORE_ADDRESS,
		formatUsd
	} from '#lib/constants/delivery.js';

	const ZIP_KEY = 'delivery-zip';
	const minFee = Math.min(...DELIVERY_TIERS.map((t) => t.price));
	const directionsUrl = 'https://maps.google.com/?q=1355+Sagamore+Pkwy+N,+Lafayette,+IN+47904';

	let zip = $state('');
	let pending = $state(false);
	let result = $state('');
	let errorMessage = $state('');

	onMount(() => {
		try {
			zip = localStorage.getItem(ZIP_KEY) ?? '';
		} catch {
			// Storage can be blocked; the field just starts empty.
		}
	});

	/** @param {SubmitEvent} e */
	async function checkZip(e) {
		e.preventDefault();
		const value = zip.trim();
		pending = true;
		result = '';
		errorMessage = '';
		try {
			const res = await fetch('/api/shipping-quote', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ zip: value })
			});
			const data = await res.json();
			// The field was edited while this request was in flight.
			if (value !== zip.trim()) return;
			if (!res.ok) {
				errorMessage = data.error;
				return;
			}
			result = `${data.label} to ${value}: ${formatUsd(data.fee)}`;
			try {
				localStorage.setItem(ZIP_KEY, value);
			} catch {
				// Not essential.
			}
		} catch {
			errorMessage = 'We could not check that ZIP code. Please try again.';
		} finally {
			pending = false;
		}
	}
</script>

<div
	class="mt-6 space-y-4 rounded-[var(--radius-lg)] border border-brand-light bg-white p-4 text-sm text-brand-mid-text"
>
	<div>
		<p class="font-bold text-brand-dark">Free in-store pickup</p>
		<p>{STORE_ADDRESS}</p>
		<a
			href={directionsUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="inline-flex min-h-11 items-center font-semibold text-brand-brown-text underline"
			>Get directions</a
		>
	</div>
	<div class="border-t border-brand-light pt-4">
		<p class="font-bold text-brand-dark">
			Delivery from {formatUsd(minFee)} within {DELIVERY_LIMIT_MILES} miles
		</p>
		<form class="mt-2 flex flex-wrap items-center gap-2" onsubmit={checkZip}>
			<label for="delivery-zip" class="sr-only">ZIP code</label>
			<input
				id="delivery-zip"
				type="text"
				inputmode="numeric"
				autocomplete="postal-code"
				maxlength="10"
				placeholder="ZIP code"
				bind:value={zip}
				oninput={() => {
					result = '';
					errorMessage = '';
				}}
				class="min-h-11 w-32 rounded-[var(--radius-md)] border-brand-mid text-base text-brand-dark focus:border-brand-brown focus:ring-brand-brown"
			/>
			<button
				type="submit"
				disabled={pending}
				class="min-h-11 rounded-[var(--radius-md)] border border-brand-brown px-4 font-semibold text-brand-brown-text hover:bg-brand-brown/5 focus-visible:ring-2 focus-visible:ring-brand-brown focus-visible:outline-none disabled:opacity-60"
			>
				{pending ? 'Checking...' : 'See delivery price'}
			</button>
		</form>
		<div aria-live="polite">
			{#if result}
				<p class="mt-2 font-semibold text-brand-dark">{result}</p>
			{:else if errorMessage}
				<p class="mt-2 text-red-700">{errorMessage}</p>
			{/if}
		</div>
		<a
			href="/delivery"
			class="inline-flex min-h-11 items-center font-semibold text-brand-brown-text underline"
			>Delivery &amp; setup prices</a
		>
	</div>
</div>
