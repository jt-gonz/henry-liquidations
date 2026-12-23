<!-- Pickup and delivery facts shown under Add to Cart, with a ZIP fee check. -->
<script>
	import DeliveryEstimate from '$lib/components/product/DeliveryEstimate.svelte';
	import StoreStatus from '$lib/components/StoreStatus.svelte';
	import {
		DELIVERY_LIMIT_MILES,
		DELIVERY_TIERS,
		STORE_ADDRESS,
		formatUsd
	} from '$lib/constants/delivery.js';

	const minFee = Math.min(...DELIVERY_TIERS.map((t) => t.price));
	const directionsUrl = `https://maps.google.com/?q=${encodeURIComponent(STORE_ADDRESS)}`;
	const link =
		'inline-flex min-h-11 items-center font-semibold text-brand-action underline underline-offset-2 hover:text-brand-dark';
</script>

<div
	class="mt-6 divide-y divide-brand-light rounded-[var(--radius-xl)] bg-brand-bg px-5 text-sm text-brand-mid-text"
>
	<div class="py-4">
		<p class="text-base font-bold text-brand-dark">Free in-store pickup</p>
		<p class="mt-0.5">{STORE_ADDRESS}</p>
		<p class="mt-0.5"><StoreStatus /></p>
		<a href={directionsUrl} target="_blank" rel="noopener noreferrer" class={link}>Get directions</a
		>
	</div>
	<div class="py-4">
		<p class="mb-2 text-base font-bold text-brand-dark">
			Delivery from {formatUsd(minFee)} within {DELIVERY_LIMIT_MILES} miles
		</p>
		<DeliveryEstimate />
		<a href="/delivery" class={link}>Delivery &amp; setup prices</a>
	</div>
</div>
