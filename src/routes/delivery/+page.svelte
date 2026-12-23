<!-- Delivery & Setup Prices -->
<script>
	import { enhance } from '$app/forms';
	import { page } from '$app/stores';
	import { resolve } from '$app/paths';
	import { DEFAULT_OG_IMAGE } from '$lib/constants/seo.js';
	import {
		DELIVERY_TIERS,
		DELIVERY_LIMIT_MILES,
		STORE_ADDRESS,
		STORE_PHONE_DISPLAY,
		STORE_PHONE_TEL,
		formatUsd
	} from '$lib/constants/delivery.js';
	import PriceTag from '$lib/components/ui/PriceTag.svelte';
	import {
		BED_SETUP,
		SEATING_SETUP,
		DINING_SETUP,
		UPPER_FLOOR_SETUP
	} from '$lib/constants/setup.js';

	/** @type {{ form?: any }} */
	let { form } = $props();

	let loading = $state(false);

	const pageTitle = "Delivery & Setup Prices | Henry's Liquidation Store";
	const pageDescription =
		"Delivery and setup prices from Henry's Liquidation Store in Lafayette, IN, plus a ZIP code delivery estimate.";
	let ogImage = $derived($page.url.origin + DEFAULT_OG_IMAGE);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<link rel="canonical" href={$page.url.origin + '/delivery'} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:type" content="website" />
	<meta property="og:image" content={ogImage} />
	<meta property="og:url" content={$page.url.origin + '/delivery'} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:image" content={ogImage} />
</svelte:head>

<div class="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
	<h1 class="text-3xl font-extrabold text-brand-dark sm:text-4xl">Delivery &amp; Setup Prices</h1>
	<p class="mt-4 text-base leading-7 text-gray-600">
		These are the delivery and setup prices posted in our store at
		<strong class="text-brand-dark">{STORE_ADDRESS}</strong>. Use the estimator to see which
		delivery price applies to your ZIP code. See also our
		<a href={resolve('/shipping-policy')} class="font-semibold text-brand-brown-text underline"
			>Shipping &amp; Delivery Policy</a
		>.
	</p>
	<!-- Checkout, the cart quote and this page all use the same price table (delivery.js). -->
	<p class="mt-3 text-sm leading-6 text-gray-600">The store confirms the final delivery price.</p>

	<!-- ZIP estimator -->
	<section
		class="mt-8 rounded-[var(--radius-xl)] bg-brand-bg p-5 sm:p-8"
		aria-labelledby="estimate-heading"
	>
		<h2 id="estimate-heading" class="text-2xl font-bold text-brand-dark">
			Estimate your delivery price
		</h2>
		<form
			method="POST"
			action="?/estimate"
			class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start"
			use:enhance={() => {
				loading = true;
				return async ({ update }) => {
					await update({ reset: false });
					loading = false;
				};
			}}
		>
			<div class="flex-1">
				<label for="zip" class="block text-sm font-semibold text-brand-dark">ZIP code</label>
				<input
					id="zip"
					name="zip"
					type="text"
					inputmode="numeric"
					autocomplete="postal-code"
					maxlength="10"
					pattern={'[0-9]{5}(-?[0-9]{4})?'}
					required
					value={form?.zip ?? ''}
					aria-describedby="zip-help {form?.error ? 'zip-error' : ''}"
					aria-invalid={form?.error ? 'true' : undefined}
					class="mt-1 block min-h-12 w-full rounded-[var(--radius-md)] border-brand-mid/60 bg-white text-base text-brand-dark focus:border-brand-brown focus:ring-brand-brown"
				/>
				<p id="zip-help" class="mt-1 text-xs text-brand-mid-text">
					5-digit US ZIP code (ZIP+4 is fine)
				</p>
			</div>
			<button
				type="submit"
				disabled={loading}
				class="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-md)] bg-brand-action px-8 text-base font-semibold text-white transition-colors hover:bg-brand-action-hover focus-visible:ring-2 focus-visible:ring-brand-brown focus-visible:ring-offset-2 disabled:opacity-50 sm:mt-6"
			>
				{loading ? 'Estimating…' : 'Estimate'}
			</button>
		</form>

		<div aria-live="polite" class="mt-4">
			{#if form?.error}
				<p id="zip-error" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
					{form.error}
				</p>
			{:else if form?.outside}
				<div class="rounded-[var(--radius-lg)] bg-white p-4">
					<p class="text-base font-semibold text-brand-dark">
						Outside our delivery area (about {form.miles} miles from our store in a straight line).
					</p>
					<p class="mt-2 text-sm leading-6 text-gray-600">
						We deliver up to {DELIVERY_LIMIT_MILES} miles. Please call
						<a href="tel:{STORE_PHONE_TEL}" class="font-semibold text-brand-brown-text underline"
							>{STORE_PHONE_DISPLAY}</a
						>
						or choose in-store pickup.
					</p>
				</div>
			{:else if form?.price}
				<div class="rounded-[var(--radius-lg)] bg-white p-4">
					<p class="text-sm text-brand-mid-text">Estimated delivery price for ZIP {form.zip}</p>
					<p class="mt-2 flex items-center gap-2">
						<PriceTag price={form.price} size="lg" />
						<span class="text-base font-medium text-brand-mid-text">estimate</span>
					</p>
					<p class="mt-2 text-sm leading-6 text-gray-600">
						{form.miles < 1 ? 'Less than 1 mile' : `About ${form.miles} miles`} from our store in a straight
						line ({form.tierLabel} tier). This is an estimate based on straight-line distance. Driving
						distance is longer, and prices near a tier boundary may change. The store confirms the final
						delivery price.
					</p>
					<p class="mt-3 text-sm font-semibold text-brand-dark">
						Call <a
							href="tel:{STORE_PHONE_TEL}"
							class="inline-flex min-h-11 items-center text-brand-brown-text underline"
							>{STORE_PHONE_DISPLAY}</a
						> to confirm.
					</p>
				</div>
			{/if}
		</div>
	</section>

	<div class="mt-12 space-y-12">
		<!-- Delivery tiers -->
		<section aria-labelledby="delivery-heading">
			<h2 id="delivery-heading" class="text-2xl font-bold text-brand-dark">Delivery</h2>
			<div class="mt-3 border-y border-brand-light">
				<table class="w-full divide-y divide-brand-light text-sm sm:text-base">
					<caption class="sr-only">Delivery price by distance from the store</caption>
					<thead>
						<tr>
							<th scope="col" class="py-3 pr-2 text-left font-semibold text-brand-dark">Distance</th
							>
							<th
								scope="col"
								class="py-3 pl-3 text-right align-bottom font-semibold text-brand-dark">Price</th
							>
						</tr>
					</thead>
					<tbody class="divide-y divide-brand-light">
						{#each DELIVERY_TIERS as tier (tier.label)}
							<tr>
								<th scope="row" class="py-3 pr-2 text-left font-normal text-brand-dark"
									>{tier.label}</th
								>
								<td class="py-3 pl-3 text-right font-bold text-brand-dark tabular-nums"
									>{formatUsd(tier.price)}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="mt-3 text-sm leading-6 text-gray-600">
				We deliver up to {DELIVERY_LIMIT_MILES} miles from our store. Distances are straight-line; beyond
				{DELIVERY_LIMIT_MILES} miles please call us.
			</p>
			<!-- TODO(owner): the sign has no 10-20 mile tier; $90 is an owner decision. -->
		</section>

		<!-- Setup -->
		<section aria-labelledby="setup-heading">
			<h2 id="setup-heading" class="text-2xl font-bold text-brand-dark">Setup</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				Setup is optional and only available with delivery. You can add it in your cart for items
				that qualify. For any item marked "Call to add setup" (including beds with storage), please
				call us.
			</p>

			<h3 class="mt-6 text-lg font-bold text-brand-dark">Bed sets</h3>
			<div class="mt-2 border-y border-brand-light">
				<table class="w-full divide-y divide-brand-light text-sm sm:text-base">
					<caption class="sr-only">Setup price for bed sets</caption>
					<thead>
						<tr>
							<th scope="col" class="py-3 pr-2 text-left font-semibold text-brand-dark">Set</th>
							<th
								scope="col"
								class="py-3 pl-3 text-right align-bottom font-semibold text-brand-dark">Price</th
							>
							<th
								scope="col"
								class="py-3 pl-3 text-right align-bottom font-semibold text-brand-dark"
								>With storage</th
							>
						</tr>
					</thead>
					<tbody class="divide-y divide-brand-light">
						{#each BED_SETUP as row (row.size)}
							<tr>
								<th scope="row" class="py-3 pr-2 text-left font-normal text-brand-dark"
									>{row.name}</th
								>
								<td class="py-3 pl-3 text-right font-bold text-brand-dark tabular-nums"
									>{formatUsd(row.price)}</td
								>
								<td class="py-3 pl-3 text-right font-bold text-brand-dark tabular-nums"
									>{formatUsd(row.withStorage)}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<h3 class="mt-8 text-lg font-bold text-brand-dark">Living room</h3>
			<div class="mt-2 border-y border-brand-light">
				<table class="w-full divide-y divide-brand-light text-sm sm:text-base">
					<caption class="sr-only">Setup price for seating sets</caption>
					<tbody class="divide-y divide-brand-light">
						{#each SEATING_SETUP as row (row.name)}
							<tr>
								<th scope="row" class="py-3 pr-2 text-left font-normal text-brand-dark"
									>{row.name}</th
								>
								<td class="py-3 pl-3 text-right font-bold text-brand-dark tabular-nums"
									>{formatUsd(row.price)}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<!-- TODO(owner): the sign lists these under a heading written "Selectional" (probably
			     "Sectional") but the items are dining sets; confirm the heading. -->
			<h3 class="mt-8 text-lg font-bold text-brand-dark">Dining table sets</h3>
			<div class="mt-2 border-y border-brand-light">
				<table class="w-full divide-y divide-brand-light text-sm sm:text-base">
					<caption class="sr-only">Setup price for dining table sets</caption>
					<tbody class="divide-y divide-brand-light">
						{#each DINING_SETUP as row (row.name)}
							<tr>
								<th scope="row" class="py-3 pr-2 text-left font-normal text-brand-dark"
									>{row.name}</th
								>
								<td class="py-3 pl-3 text-right font-bold text-brand-dark tabular-nums"
									>{formatUsd(row.price)}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<h3 class="mt-8 text-lg font-bold text-brand-dark">Upper floors</h3>
			<p class="mt-2 text-base leading-7 text-gray-600">
				Second floor setup is {formatUsd(UPPER_FLOOR_SETUP.secondFloor)} (added once to the order's setup).
				Third floor or higher it is
				{formatUsd(UPPER_FLOOR_SETUP.thirdFloorOrMorePerPiece)} per piece instead. A piece is each unit
				of furniture that is set up.
			</p>
			<!-- TODO(owner): confirm that $190 and "$20 per piece" are the intended charges (second floor
			     flat $190; third floor or higher $20 per piece instead of the $190) and the meaning of
			     "piece" (a bed set = 3, sofa and loveseat = 2, sofa, loveseat and chair = 3, an N pc
			     dining set = N, counted per unit). -->
		</section>

		<p class="text-base leading-7 text-gray-600">
			Questions about delivery or setup? Call
			<a href="tel:{STORE_PHONE_TEL}" class="font-semibold text-brand-brown-text underline"
				>{STORE_PHONE_DISPLAY}</a
			>.
		</p>
	</div>
</div>
