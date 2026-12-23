<!-- ZIP code check: the delivery price to one address, from /api/shipping-quote. -->
<script>
	import { onMount } from 'svelte';
	import { formatUsd } from '$lib/constants/delivery.js';

	const ZIP_KEY = 'delivery-zip';

	/** @type {{ id?: string }} */
	let { id = 'delivery-zip' } = $props();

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

<form class="flex flex-wrap items-center gap-2" onsubmit={checkZip}>
	<label for={id} class="sr-only">ZIP code</label>
	<input
		{id}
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
		class="min-h-12 w-32 rounded-[var(--radius-md)] border-brand-mid bg-white text-base text-brand-dark focus:border-brand-brown focus:ring-brand-brown"
	/>
	<button
		type="submit"
		disabled={pending}
		class="min-h-12 rounded-[var(--radius-md)] border border-brand-action bg-white px-4 font-semibold text-brand-action hover:bg-brand-bg disabled:opacity-60"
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
