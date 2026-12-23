<!-- Shipping & Delivery Policy -->
<script>
	import { page } from '$app/stores';
	import { resolve } from '$app/paths';
	import {
		DELIVERY_TIERS,
		DELIVERY_LIMIT_MILES,
		STORE_EMAIL,
		formatUsd
	} from '$lib/constants/delivery.js';
	import HolidayHours from '$lib/components/seasonal/HolidayHours.svelte';
	import { STORE_HOURS } from '$lib/constants/hours.js';
	import { DEFAULT_OG_IMAGE } from '$lib/constants/seo.js';

	const pageTitle = "Shipping & Delivery Policy | Henry's Liquidation Store";
	const pageDescription =
		'Read our delivery policy, including processing times, delivery prices by distance, setup and in-store pickup.';
	let ogImage = $derived($page.url.origin + DEFAULT_OG_IMAGE);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<link rel="canonical" href={$page.url.origin + '/shipping-policy'} />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:type" content="website" />
	<meta property="og:image" content={ogImage} />
	<meta property="og:url" content={$page.url.origin + '/shipping-policy'} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:image" content={ogImage} />
</svelte:head>

<div class="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
	<h1 class="text-3xl font-extrabold text-brand-dark sm:text-4xl">
		Shipping &amp; Delivery Policy
	</h1>
	<p class="mt-3 text-sm text-gray-500"><strong>Last updated:</strong> December 2026</p>
	<p class="mt-4 text-base leading-7 text-gray-600">
		Thank you for visiting and shopping at <strong class="text-brand-dark"
			>Henry's Liquidation Store</strong
		>. Following are the terms and conditions that constitute our Shipping &amp; Delivery Policy.
	</p>

	<p class="mt-4 text-base leading-7 text-gray-600">
		Looking for delivery and setup prices or a ZIP code estimate? See
		<a href={resolve('/delivery')} class="font-semibold text-brand-brown-text underline"
			>Delivery &amp; Setup Prices</a
		>.
	</p>

	<div class="mt-10 space-y-10">
		<!-- 1 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">1. Processing Time</h2>
			<div class="mt-3 space-y-3 text-base leading-7 text-gray-600">
				<p>
					All orders are processed within <strong class="text-brand-dark">2–3 business days</strong
					>. Orders are not delivered on weekends or holidays.
				</p>
				<!-- TODO(owner): the 2-3 business days processing time and the weekend/holiday sentence are
				     carried over unchanged from the original policy; confirm they match how the store
				     really works (the store is open Sundays). -->
				<p>
					If we are experiencing a high volume of orders, delivery may be delayed by a few days. If
					there will be a significant delay with your order, we will contact you via email or
					telephone.
				</p>
			</div>
		</section>

		<!-- 2 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">2. Delivery Prices &amp; Estimates</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				The delivery charge for your order is calculated and displayed at checkout based on the
				distance from our store to your ZIP code, using the delivery prices below.
			</p>
			<div class="mt-4 overflow-hidden rounded-[var(--radius-lg)] ring-1 ring-brand-light">
				<table class="min-w-full divide-y divide-brand-light text-sm">
					<thead class="bg-brand-bg">
						<tr>
							<th class="py-3 pr-3 pl-4 text-left font-semibold text-brand-dark">Delivery Method</th
							>
							<th class="px-3 py-3 text-left font-semibold text-brand-dark">Estimated Delivery</th>
							<th class="px-3 py-3 text-left font-semibold text-brand-dark">Cost</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-brand-light bg-white">
						<!-- Delivery prices come from $lib/constants/delivery.js (single source of truth).
						     The 1–3 Business Days estimate was only ever stated for the old 20-mile local zone,
						     so it is kept for tiers up to 20 miles and not extended to farther tiers. -->
						{#each DELIVERY_TIERS as tier (tier.label)}
							<tr>
								<td class="py-3 pr-3 pl-4 text-gray-700"
									><strong>Delivery</strong> ({tier.label})</td
								>
								<td class="px-3 py-3 text-gray-600"
									>{tier.maxMiles <= 20 ? '1–3 Business Days' : 'Confirmed by the store'}</td
								>
								<td class="px-3 py-3 font-semibold text-brand-dark">{formatUsd(tier.price)}</td>
							</tr>
						{/each}
						<tr>
							<td class="py-3 pr-3 pl-4 text-gray-700"><strong>In-Store Pickup</strong></td>
							<td class="px-3 py-3 text-gray-600">Ready in 24 hours</td>
							<td class="px-3 py-3 font-semibold text-brand-mid-text">Free</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p class="mt-3 text-sm text-gray-500 italic">Delivery delays can occasionally occur.</p>
		</section>

		<!-- 3 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">3. Local Delivery</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				We deliver from our store in
				<strong class="text-brand-dark">Lafayette, Indiana</strong>. Delivery prices depend on the
				distance from our store, as shown in the table above. We deliver up to {DELIVERY_LIMIT_MILES}
				miles from our store; beyond that, please call us. Optional setup (delivery orders only) can be
				added in your cart for items that qualify. For setup prices and a ZIP code estimate, see
				<a href={resolve('/delivery')} class="font-semibold text-brand-brown-text underline"
					>Delivery &amp; Setup Prices</a
				>. The store confirms the final delivery price.
			</p>
			<ul class="mt-3 list-outside list-disc space-y-2 pl-5 text-base leading-7 text-gray-600">
				<li>
					Delivery to your ZIP code is priced at checkout from the delivery prices above. If we
					can't price your ZIP code online, please call us.
				</li>
				<li>Our local team will contact you to schedule a drop-off time.</li>
				<li>
					Setup is optional, is available on delivery orders only, and is chosen in your cart. Items
					that do not qualify for online setup show "Call to add setup".
				</li>
			</ul>
		</section>

		<!-- 4 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">4. In-Store Pickup</h2>
			<div class="mt-3 space-y-3 text-base leading-7 text-gray-600">
				<p>
					You can skip the delivery fee with free local pickup at
					<strong class="text-brand-dark">1355 Sagamore Pkwy N, Lafayette, IN 47904</strong>. After
					placing your order and selecting local pickup at checkout, your order will be prepared and
					ready for pick up within <strong class="text-brand-dark">1 to 2 business days</strong>. We
					will send you an email when your order is ready along with instructions.
				</p>
				<p><strong class="text-brand-dark">Pickup Hours:</strong></p>
				<ul class="list-outside list-disc space-y-1 pl-5">
					{#each STORE_HOURS as h (h.label)}
						<li>{h.label}: {h.display}</li>
					{/each}
				</ul>
				<HolidayHours />
				<p class="text-sm text-gray-500 italic">
					Please bring your order confirmation email and a valid photo ID.
				</p>
			</div>
		</section>

		<!-- 5 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">5. P.O. Boxes and APO/FPO Addresses</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				A physical street address is required for delivery. We
				<strong class="text-brand-dark">cannot</strong> deliver to P.O. boxes or APO/FPO addresses.
			</p>
		</section>

		<!-- 6 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">6. Damages</h2>
			<!-- TODO(owner/legal): reworded from carrier-claim language (original: not liable for products
			     damaged or lost during shipping; contact the carrier to file a claim; inspect freight and
			     note DAMAGED on the bill of lading). The store delivers with its own team, so the carrier
			     steps no longer apply. The no-liability meaning is kept; who handles a damage report is a
			     question for the owner and legal review. -->
			<p class="mt-3 text-base leading-7 text-gray-600">
				Henry's Liquidation Store is not liable for any products damaged or lost during delivery. If
				you received your order damaged, please contact us.
			</p>
			<ul class="mt-3 list-outside list-disc space-y-2 pl-5 text-base leading-7 text-gray-600">
				<li>
					<strong class="text-brand-dark">Important:</strong> Please save all packaging materials and
					damaged goods.
				</li>
				<li>
					<strong class="text-brand-dark">Inspection:</strong> We highly recommend inspecting your
					items <strong class="text-brand-dark">upon delivery</strong> and pointing out any visible damage
					to our delivery team.
				</li>
			</ul>
		</section>

		<!-- 7 -->
		<section>
			<h2 class="text-xl font-bold text-brand-dark">7. International Delivery</h2>
			<p class="mt-3 text-base leading-7 text-gray-600">
				We currently do not deliver or ship outside the United States.
			</p>
		</section>

		<!-- Contact -->
		<section class="rounded-[var(--radius-xl)] bg-brand-bg px-5 py-6">
			<h2 class="text-xl font-bold text-brand-dark">Contact Us</h2>
			<p class="mt-2 text-base leading-7 text-gray-600">
				If you have any questions about this Shipping Policy, please contact us:
			</p>
			<ul class="mt-2 text-base text-gray-600">
				<li class="flex min-h-11 items-center break-all">
					<a
						href="mailto:{STORE_EMAIL}"
						class="inline-flex min-h-11 items-center text-brand-mid-text underline hover:text-brand-dark"
					>
						{STORE_EMAIL}
					</a>
				</li>
				<li class="flex min-h-11 items-center break-all">
					<a
						href="tel:+17659772492"
						class="inline-flex min-h-11 items-center text-brand-mid-text underline hover:text-brand-dark"
					>
						(765) 977-2492
					</a>
				</li>
			</ul>
		</section>
	</div>
</div>
