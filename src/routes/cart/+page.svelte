<!-- Cart Page -->
<script>
	import { cart, removeFromCart, updateQuantity, clearCart } from '$lib/stores/cart.js';
	import { onMount } from 'svelte';
	import { getColorName } from '$lib/constants/colors.js';
	import { track } from '@vercel/analytics';
	import { trackAd } from '$lib/ads.js';
	import Button from '$lib/components/ui/Button.svelte';
	import PriceTag from '$lib/components/ui/PriceTag.svelte';
	import { formatPrice } from '$lib/utils/price.js';
	import { parseZip } from '$lib/utils/zip.js';
	import {
		DELIVERY_TIERS,
		STORE_ADDRESS,
		STORE_PHONE_DISPLAY,
		STORE_PHONE_TEL,
		formatUsd
	} from '$lib/constants/delivery.js';
	import HolidayHours from '$lib/components/seasonal/HolidayHours.svelte';
	import { STORE_HOURS } from '$lib/constants/hours.js';
	import { EXCHANGE_ONLY_LABEL } from '$lib/constants/policy.js';
	import { imageUrl } from '$lib/utils/image.js';

	let { data } = $props();

	const ZIP_KEY = 'delivery-zip';
	const minDeliveryPrice = Math.min(...DELIVERY_TIERS.map((t) => t.price));

	let items = $derived($cart);
	let total = $derived(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
	let itemCount = $derived(items.reduce((sum, item) => sum + item.quantity, 0));

	const PLACEHOLDER_IMAGE =
		'data:image/svg+xml;utf8,' +
		encodeURIComponent(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="8" fill="#FBF3E9"/><g fill="none" stroke="#8A7A6D" stroke-width="2"><path d="M20 52l12-12a4 4 0 015 0l12 12m-6-6l4-4a4 4 0 015 0l8 8" stroke-linecap="round" stroke-linejoin="round"/><rect x="16" y="18" width="48" height="44" rx="4"/><circle cx="30" cy="30" r="3"/></g></svg>'
		);

	/** @param {Event} event */
	function handleImageError(event) {
		const img = /** @type {HTMLImageElement} */ (event.currentTarget);
		img.onerror = null;
		img.src = PLACEHOLDER_IMAGE;
	}

	let checkingOut = $state(false);
	let checkoutError = $state('');

	let fulfillment = $state(/** @type {'pickup' | 'ship'} */ ('pickup'));
	let zip = $state('');
	let quote = $state(/** @type {{ fee: number, label: string, zip: string } | null} */ (null));
	let quoteError = $state('');
	let quoting = $state(false);
	let quoteRequestId = 0;
	// A quote only counts while the field still holds the ZIP it was priced for.
	let shippingQuote = $derived(quote && quote.zip === parseZip(zip) ? quote : null);

	let confirmingClear = $state(false);

	// Live availability by product id; kept out of the persisted cart.
	/** @type {Map<string, { inStock: boolean, available: number | null }>} */
	let stock = $state.raw(new Map());

	/** @param {{ id: string, quantity: number }} item */
	function stockProblem(item) {
		const s = stock.get(String(item.id));
		if (!s) return '';
		if (!s.inStock || s.available === 0) {
			return 'Sold out. Remove this item to check out.';
		}
		if (s.available !== null && item.quantity > s.available) {
			return `Only ${s.available} left. Lower the quantity to check out.`;
		}
		return '';
	}
	let hasStockProblem = $derived(items.some((i) => stockProblem(i)));

	// ── Setup (optional, delivery orders only). All eligibility, prices and
	// totals shown here come from /api/setup-quote (server); checkout
	// recomputes them again and never trusts these numbers.
	/** @type {Record<string, boolean>} */
	let setupChoice = $state({});
	let floor = $state(/** @type {'ground' | 'second' | 'third_plus'} */ ('ground'));
	/** @type {any[]} */
	let setupOptions = $state([]);
	let setupTotal = $state(0);
	let setupPieces = $state(0);
	let setupError = $state('');
	let setupPending = $state(false);
	let setupRequestId = 0;

	/** @param {{ id: string, color?: string }} item */
	const lineKey = (item) => (item.color ? `${item.id}-${item.color}` : item.id);
	let anySetupChosen = $derived(items.some((i) => setupChoice[lineKey(i)]));
	// Checkout charges for setup, so wait until its price is in the total shown.
	let setupUnpriced = $derived(
		fulfillment === 'ship' && anySetupChosen && (setupPending || !!setupError)
	);

	async function refreshSetup() {
		const requestId = ++setupRequestId;
		if (fulfillment !== 'ship' || items.length === 0) {
			setupOptions = [];
			setupTotal = 0;
			setupPieces = 0;
			setupError = '';
			setupPending = false;
			return;
		}
		setupPending = true;
		const chosen = items.some((i) => setupChoice[lineKey(i)]);
		try {
			const res = await fetch('/api/setup-quote', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					items: items.map((i) => ({
						id: i.id,
						quantity: i.quantity,
						...(setupChoice[lineKey(i)] ? { setup: true } : {})
					})),
					fulfillmentMethod: 'ship',
					...(chosen ? { floor } : {})
				})
			});
			const data = await res.json();
			if (requestId !== setupRequestId) return;
			setupOptions = data.options ?? setupOptions;
			if (!res.ok) {
				setupError = data.error || 'Could not price setup. Please try again.';
				setupTotal = 0;
				setupPieces = 0;
				return;
			}
			setupError = '';
			setupTotal = data.setup?.total ?? 0;
			setupPieces = data.setup?.pieces ?? 0;
		} catch {
			if (requestId === setupRequestId) {
				setupError = 'Network error while pricing setup.';
				setupTotal = 0;
				setupPieces = 0;
			}
		} finally {
			if (requestId === setupRequestId) setupPending = false;
		}
	}

	$effect(() => {
		// Re-run when delivery mode, cart lines/quantities, choices or floor change.
		void [fulfillment, floor, JSON.stringify(setupChoice)];
		void items.map((i) => `${lineKey(i)}:${i.quantity}`).join('|');
		refreshSetup();
	});

	/** @param {number} index */
	const optionFor = (index) => setupOptions.find((o) => o.index === index);

	let orderTotal = $derived(
		(fulfillment === 'ship' && shippingQuote ? total + shippingQuote.fee : total) +
			(fulfillment === 'ship' && anySetupChosen ? setupTotal : 0)
	);

	function selectFulfillment(/** @type {'pickup' | 'ship'} */ method) {
		fulfillment = method;
		if (method === 'pickup') {
			quoteRequestId++;
			quoting = false;
			quote = null;
			quoteError = '';
			setupChoice = {};
			floor = 'ground';
		} else if (parseZip(zip) && !shippingQuote) {
			checkShippingCost();
		}
	}

	/** @param {Event} event */
	function handleZipInput(event) {
		zip = /** @type {HTMLInputElement} */ (event.currentTarget).value;
		if (quote && quote.zip === parseZip(zip)) return;
		quoteRequestId++;
		quoting = false;
		quote = null;
		quoteError = '';
		if (/^\d{5}$/.test(zip.trim())) checkShippingCost();
	}

	async function checkShippingCost() {
		const requestedZip = parseZip(zip);
		const requestId = ++quoteRequestId;
		quote = null;
		if (!requestedZip) {
			quoting = false;
			quoteError = 'Please enter a valid 5-digit ZIP code.';
			return;
		}

		quoting = true;
		quoteError = '';

		try {
			const res = await fetch('/api/shipping-quote', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ zip: requestedZip })
			});
			const result = await res.json();
			if (requestId !== quoteRequestId) return;

			if (!res.ok) {
				quoteError = result.error || 'Could not calculate the delivery fee. Please try again.';
				return;
			}

			quote = { fee: result.fee, label: result.label, zip: requestedZip };
			try {
				localStorage.setItem(ZIP_KEY, requestedZip);
			} catch {
				// Storage can be blocked; the quote still works.
			}
		} catch {
			if (requestId === quoteRequestId) {
				quoteError = 'Network error. Please check your connection and try again.';
			}
		} finally {
			if (requestId === quoteRequestId) quoting = false;
		}
	}

	const pageTitle = "Your Cart | Henry's Liquidation Store";

	async function syncCart() {
		if ($cart.length === 0) return;

		try {
			const res = await fetch('/api/products/batch', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ids: $cart.map((i) => i.id) })
			});

			if (res.ok) {
				const { products } = await res.json();
				// Create a map for O(1) lookup
				/** @type {Map<string, any>} */
				const productMap = new Map(products.map(/** @param {any} p */ (p) => [String(p.id), p]));

				// A product missing from the response no longer exists, so checkout would refuse it.
				stock = new Map(
					$cart.map((i) => {
						const fresh = productMap.get(String(i.id));
						return [
							String(i.id),
							{
								inStock: !!fresh?.in_stock,
								available: fresh?.available_quantity ?? null
							}
						];
					})
				);

				cart.update((currentItems) => {
					return currentItems.map((item) => {
						const fresh = productMap.get(item.id);
						if (!fresh) return item;

						// Update details
						return {
							...item,
							price: Number(fresh.price),
							name: fresh.name,
							image_url: fresh.image_url?.[0] ?? item.image_url,
							slug: fresh.slug
						};
					});
				});
			}
		} catch (err) {
			console.error('Failed to sync cart prices:', err);
		}
	}

	onMount(() => {
		try {
			zip = parseZip(localStorage.getItem(ZIP_KEY)) ?? '';
		} catch {
			// Storage can be blocked; the field just starts empty.
		}
		syncCart();
	});

	// Back from Stripe can restore this page from the bfcache mid-redirect.
	/** @param {PageTransitionEvent} event */
	function handlePageShow(event) {
		if (!event.persisted) return;
		checkingOut = false;
		syncCart();
	}

	async function handleCheckout() {
		checkingOut = true;
		checkoutError = '';

		try {
			// Track checkout initiation
			track('checkout_initiated', {
				item_count: itemCount,
				total_value: total,
				// track() only allows flat property values, not arrays/objects.
				cart_items: JSON.stringify(
					items.map((item) => ({
						product_id: item.id,
						product_name: item.name,
						quantity: item.quantity,
						price: item.price
					}))
				)
			});

			trackAd((ads) =>
				ads.beginCheckout(
					items.map((item) => ({
						id: String(item.id),
						name: item.name,
						price: Number(item.price),
						quantity: item.quantity
					}))
				)
			);

			const res = await fetch('/api/checkout', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					items: items.map((item) => ({
						id: item.id,
						quantity: item.quantity,
						...(item.color ? { color: item.color } : {}),
						...(fulfillment === 'ship' && setupChoice[lineKey(item)] ? { setup: true } : {})
					})),
					fulfillmentMethod: fulfillment,
					...(fulfillment === 'ship' ? { zip } : {}),
					...(fulfillment === 'ship' && anySetupChosen ? { floor } : {})
				})
			});

			const result = await res.json();

			if (!res.ok) {
				checkoutError = result.error || 'Something went wrong. Please try again.';
				syncCart();
				return;
			}

			// Redirect to Stripe Checkout
			if (result.url) {
				window.location.href = result.url;
				return; // keep spinner active while redirecting
			}

			checkoutError = 'No checkout URL returned. Please try again.';
		} catch {
			checkoutError = 'Network error. Please check your connection and try again.';
		} finally {
			if (checkoutError) {
				checkingOut = false;
			}
		}
	}
</script>

<svelte:window onpageshow={handlePageShow} />

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content="Review the items in your cart and check out securely." />
	<meta name="robots" content="noindex, follow" />
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-8 sm:px-6">
	<h1 class="mb-6 text-3xl font-extrabold text-brand-dark sm:text-4xl">Your cart</h1>

	{#if items.length === 0}
		<div class="rounded-[var(--radius-xl)] bg-brand-bg px-5 py-10 sm:px-10 sm:py-14">
			<p class="text-2xl font-bold text-brand-dark">Your cart is empty.</p>
			<p class="mt-2 text-brand-mid-text">
				Looks like you haven't added anything to your cart yet.
			</p>
			<div class="mt-6 flex flex-col gap-3 sm:flex-row">
				<Button href="/shop/washers-dryers" size="lg" class="min-h-12"
					>Shop washers &amp; dryers</Button
				>
				<Button href="/shop" variant="outline" size="lg" class="min-h-12">Shop all</Button>
			</div>
		</div>
	{:else}
		<div class="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10">
			<div class="min-w-0">
				<div class="divide-y divide-brand-light border-t border-b border-brand-light">
					{#each items as item, index (item.color ? `${item.id}-${item.color}` : item.id)}
						<div class="py-4">
							<div class="flex items-start gap-4">
								<a href="/product/{item.slug}" class="relative shrink-0">
									<img
										src={imageUrl(item.image_url, 192)}
										alt={item.name}
										class="h-24 w-24 rounded-[var(--radius-lg)] bg-brand-bg object-cover"
										onerror={handleImageError}
									/>
								</a>

								<div class="min-w-0 flex-1">
									<a
										href="/product/{item.slug}"
										class="text-base leading-snug font-bold break-words text-brand-dark hover:underline"
									>
										{item.name}
									</a>
									<div class="mt-2">
										<PriceTag price={item.price} size="sm" />
									</div>
									{#if item.color}
										<div class="mt-2 flex items-center gap-1.5">
											<span class="text-sm text-brand-mid-text">Color:</span>
											<div
												class="h-3 w-3 rounded-full border border-brand-light"
												style="background-color: {item.color}"
											></div>
											<span class="text-sm text-brand-mid-text">{getColorName(item.color)}</span>
										</div>
									{/if}
								</div>
							</div>

							<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 sm:pl-28">
								<div
									class="inline-flex items-center divide-x divide-brand-light rounded-[var(--radius-md)] border border-brand-mid/60"
								>
									<button
										onclick={() => updateQuantity(item.id, item.quantity - 1, item.color)}
										class="flex h-11 w-11 items-center justify-center rounded-l-[var(--radius-md)] text-lg text-brand-dark hover:bg-brand-bg focus-visible:-outline-offset-2"
										aria-label="Decrease quantity"
									>
										-
									</button>
									<span
										class="flex h-11 w-11 items-center justify-center text-base font-bold text-brand-dark"
										>{item.quantity}</span
									>
									<button
										onclick={() => updateQuantity(item.id, item.quantity + 1, item.color)}
										class="flex h-11 w-11 items-center justify-center rounded-r-[var(--radius-md)] text-lg text-brand-dark hover:bg-brand-bg focus-visible:-outline-offset-2"
										aria-label="Increase quantity"
									>
										+
									</button>
								</div>

								<button
									onclick={() => removeFromCart(item.id, item.color)}
									class="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-mid-text underline underline-offset-2 hover:text-brand-dark"
									aria-label="Remove {item.name}"
								>
									Remove
								</button>

								<p class="ml-auto text-base font-bold text-brand-dark tabular-nums">
									{formatPrice(item.price * item.quantity)}
								</p>
							</div>
							{#if stockProblem(item)}
								<p class="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
									{stockProblem(item)}
								</p>
							{/if}
							{#if fulfillment === 'ship'}
								{@const opt = optionFor(index)}
								{#if opt?.eligible}
									<label
										for="setup-{index}"
										class="mt-3 flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-brand-light px-3 py-2 text-sm text-brand-dark"
									>
										<input
											id="setup-{index}"
											type="checkbox"
											checked={!!setupChoice[lineKey(item)]}
											onchange={(e) =>
												(setupChoice = {
													...setupChoice,
													[lineKey(item)]: /** @type {HTMLInputElement} */ (e.currentTarget).checked
												})}
											class="h-5 w-5 shrink-0 rounded text-brand-brown focus:ring-brand-brown"
										/>
										<span class="min-w-0">
											Add setup: {opt.label}
											<span class="font-semibold"
												>{formatPrice(opt.unitPrice)}{item.quantity > 1 ? ' each' : ''}</span
											>
										</span>
									</label>
								{:else if opt}
									<p class="mt-2 text-sm text-brand-mid-text">
										Call to add setup:
										<a
											href="tel:+17659772492"
											class="inline-flex min-h-11 items-center font-semibold text-brand-brown-text underline"
											>(765) 977-2492</a
										>
									</p>
								{/if}
							{/if}
						</div>
					{/each}
				</div>

				<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
					{#if confirmingClear}
						<p class="w-full text-sm text-brand-dark sm:w-auto">
							Remove everything from your cart?
						</p>
						<button
							onclick={() => {
								clearCart();
								confirmingClear = false;
							}}
							class="min-h-11 rounded-md border border-red-700 px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
						>
							Yes, clear cart
						</button>
						<button
							onclick={() => (confirmingClear = false)}
							class="min-h-11 rounded-md border border-brand-light px-4 text-sm font-semibold text-brand-dark hover:bg-brand-bg"
							{@attach (node) => node.focus()}
						>
							Keep items
						</button>
					{:else}
						<button
							onclick={() => (confirmingClear = true)}
							class="min-h-11 text-sm text-brand-mid-text hover:text-brand-dark"
						>
							Clear cart
						</button>
					{/if}
				</div>

				<!-- Fulfillment: pickup vs ship -->
				<div class="mt-6">
					<p class="mb-3 text-lg font-bold text-brand-dark">
						How would you like to receive your order?
					</p>
					<div class="flex flex-col gap-3 sm:flex-row">
						<label
							class="flex min-h-20 flex-1 cursor-pointer items-center gap-3 rounded-[var(--radius-xl)] border-2 p-4 text-base font-semibold {fulfillment ===
							'pickup'
								? 'border-brand-action bg-brand-bg text-brand-dark'
								: 'border-brand-light text-brand-mid-text'}"
						>
							<input
								type="radio"
								name="fulfillment"
								value="pickup"
								checked={fulfillment === 'pickup'}
								onchange={() => selectFulfillment('pickup')}
								class="h-5 w-5 shrink-0 text-brand-brown focus:ring-brand-brown"
							/>
							Pick up in store (Free)
						</label>
						<label
							class="flex min-h-20 flex-1 cursor-pointer items-center gap-3 rounded-[var(--radius-xl)] border-2 p-4 text-base font-semibold {fulfillment ===
							'ship'
								? 'border-brand-action bg-brand-bg text-brand-dark'
								: 'border-brand-light text-brand-mid-text'}"
						>
							<input
								type="radio"
								name="fulfillment"
								value="ship"
								checked={fulfillment === 'ship'}
								onchange={() => selectFulfillment('ship')}
								class="h-5 w-5 shrink-0 text-brand-brown focus:ring-brand-brown"
							/>
							Deliver to me (from {formatUsd(minDeliveryPrice)})
						</label>
					</div>

					{#if fulfillment === 'pickup'}
						<p class="mt-3 text-sm text-brand-mid-text">Pick up at {STORE_ADDRESS}.</p>
					{:else}
						<div class="mt-3 flex items-end gap-2">
							<div class="flex-1">
								<label for="zip" class="mb-1 block text-sm font-semibold text-brand-dark"
									>Delivery ZIP code</label
								>
								<input
									type="text"
									id="zip"
									value={zip}
									oninput={handleZipInput}
									inputmode="numeric"
									maxlength="10"
									placeholder="e.g. 12345"
									class="min-h-12 w-full rounded-[var(--radius-md)] border border-brand-mid/60 px-3 py-2 text-base placeholder:text-brand-mid focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none"
								/>
							</div>
							<button
								onclick={checkShippingCost}
								disabled={quoting}
								class="min-h-12 rounded-[var(--radius-md)] border border-brand-action px-4 py-2 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-bg disabled:cursor-not-allowed disabled:opacity-50"
							>
								{quoting ? 'Checking…' : 'Check delivery cost'}
							</button>
						</div>
						<p class="mt-2 text-sm text-brand-mid-text">
							Use the ZIP code of the delivery address. The fee is based on it{data.onlinePayments
								? ", and if the address you enter at payment is in a different ZIP code, we'll contact you about the difference."
								: '.'}
						</p>
						{#if quoteError}
							<p class="mt-2 text-sm text-red-700" role="alert">{quoteError}</p>
						{/if}
					{/if}
				</div>

				{#if fulfillment === 'ship' && anySetupChosen}
					<fieldset class="mt-6 rounded-[var(--radius-xl)] bg-brand-bg p-4">
						<legend class="float-left w-full text-base font-bold text-brand-dark"
							>Which floor is the setup on?</legend
						>
						<div class="clear-both flex flex-col gap-2 pt-3">
							{#each [{ v: 'ground', t: 'Ground floor (no extra charge)' }, { v: 'second', t: 'Second floor ($190)' }, { v: 'third_plus', t: 'Third floor or higher ($190 plus $20 per piece)' }] as opt (opt.v)}
								<label
									class="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border-2 bg-white px-3 py-2 text-sm {floor ===
									opt.v
										? 'border-brand-action text-brand-dark'
										: 'border-brand-light text-brand-mid-text'}"
								>
									<input
										type="radio"
										name="floor"
										value={opt.v}
										checked={floor === opt.v}
										onchange={() => (floor = /** @type {any} */ (opt.v))}
										class="text-brand-brown focus:ring-brand-brown"
									/>
									{opt.t}
								</label>
							{/each}
						</div>
						<p class="mt-2 text-sm text-brand-mid-text">
							Setup is optional and for delivery orders only. A piece is each unit of furniture set
							up.
							{#if floor === 'third_plus' && setupPieces > 0}{setupPieces} pieces selected.{/if}
						</p>
					</fieldset>
				{/if}
				{#if fulfillment === 'ship' && setupError}
					<p class="mt-3 text-sm text-red-700" role="alert">{setupError}</p>
					<button
						type="button"
						onclick={refreshSetup}
						disabled={setupPending}
						class="inline-flex min-h-11 items-center text-sm font-semibold text-brand-brown-text underline disabled:opacity-50"
						>Try again</button
					>
				{/if}
			</div>

			<div
				class="min-w-0 rounded-[var(--radius-xl)] bg-brand-bg p-4 sm:p-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
			>
				<div aria-live="polite">
					<h2 class="text-lg font-bold text-brand-dark">Order summary</h2>
					<dl class="mt-3 space-y-2 text-sm text-brand-mid-text">
						<div class="flex justify-between gap-4">
							<dt>Subtotal ({itemCount} item{itemCount === 1 ? '' : 's'})</dt>
							<dd>{formatPrice(total)}</dd>
						</div>
						<div class="flex justify-between gap-4">
							{#if fulfillment === 'pickup'}
								<dt>In-store pickup</dt>
								<dd>Free</dd>
							{:else if shippingQuote}
								<dt>{shippingQuote.label}</dt>
								<dd>{formatPrice(shippingQuote.fee)}</dd>
							{:else}
								<dt>Delivery</dt>
								<dd>{quoting ? 'Checking…' : 'Enter your ZIP code'}</dd>
							{/if}
						</div>
						{#if fulfillment === 'ship' && anySetupChosen}
							<div class="flex justify-between gap-4">
								<dt>Setup</dt>
								<dd>
									{setupPending
										? 'Checking…'
										: setupError
											? 'Not priced yet'
											: formatPrice(setupTotal)}
								</dd>
							</div>
						{/if}
						<div
							class="flex items-baseline justify-between gap-4 border-t border-brand-light pt-3 text-2xl font-extrabold text-brand-dark"
						>
							<dt>
								{fulfillment === 'ship' && !shippingQuote ? 'Total before delivery' : 'Total'}
							</dt>
							<dd class="tabular-nums">{formatPrice(orderTotal)}</dd>
						</div>
					</dl>
					<p class="mt-1 text-right text-sm text-brand-mid-text">
						Any sales tax is added at checkout.
					</p>
				</div>

				<!-- Checkout -->
				<div class="mt-5">
					{#if data.onlinePayments}
						{#if checkoutError}
							<div class="mb-3 rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">
								<p role="alert">{checkoutError}</p>
								<a
									href="tel:{STORE_PHONE_TEL}"
									class="inline-flex min-h-11 items-center font-semibold underline"
									>Call {STORE_PHONE_DISPLAY}</a
								>
							</div>
						{/if}
						<Button
							onclick={handleCheckout}
							disabled={checkingOut ||
								hasStockProblem ||
								(fulfillment === 'ship' && !shippingQuote) ||
								setupUnpriced}
							size="lg"
							class="min-h-14 w-full text-lg"
						>
							{checkingOut
								? 'Redirecting to Stripe…'
								: hasStockProblem
									? 'Fix the marked items to continue'
									: fulfillment === 'ship' && !shippingQuote
										? 'Check delivery cost to continue'
										: setupUnpriced
											? setupPending
												? 'Checking setup price…'
												: 'Setup price needed to continue'
											: `Checkout · ${formatPrice(orderTotal)}`}
						</Button>
						<p class="mt-3 text-center text-sm text-brand-mid-text">
							Card details are handled by Stripe. The store never sees them.
						</p>
					{:else}
						<div
							class="rounded-[var(--radius-lg)] border-2 border-brand-action bg-white p-4 text-center"
						>
							<p class="text-base font-bold text-brand-dark">
								Online card payment is unavailable right now.
							</p>
							<p class="mt-1 text-sm text-brand-mid-text">Your cart is saved. Call us to order.</p>
							<Button href="tel:{STORE_PHONE_TEL}" size="lg" class="mt-3 min-h-11 w-full">
								Call {STORE_PHONE_DISPLAY} to order
							</Button>
							<p class="mt-3 text-sm text-brand-dark">{STORE_ADDRESS}</p>
							<ul class="mt-1 text-sm text-brand-mid-text">
								{#each STORE_HOURS as h (h.label)}
									<li>{h.label}: {h.display}</li>
								{/each}
							</ul>
							<HolidayHours />
						</div>
					{/if}
					<p class="mt-2 text-center text-sm text-brand-mid-text">{EXCHANGE_ONLY_LABEL}</p>
					{#if data.onlinePayments}
						<p class="text-center text-sm text-brand-mid-text">
							Questions before you buy?
							<a
								href="tel:{STORE_PHONE_TEL}"
								class="inline-flex min-h-11 items-center font-semibold text-brand-brown-text underline"
								>Call {STORE_PHONE_DISPLAY}</a
							>
						</p>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</div>
