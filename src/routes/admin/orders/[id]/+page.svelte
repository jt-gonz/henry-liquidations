<!-- Admin Order Detail -->
<script>
	import { enhance } from '$app/forms';
	import Badge from '$lib/components/ui/Badge.svelte';

	let { data, form } = $props();

	let order = $derived(data.order);
	let items = $derived(order.items ?? []);
	let itemsTotal = $derived(
		items.reduce(
			(/** @type {number} */ sum, /** @type {any} */ item) =>
				sum + Number(item.price) * Number(item.quantity),
			0
		)
	);
	let salesTax = $derived(Number(order.shipping_address?.sales_tax ?? 0));
	let grandTotal = $derived(itemsTotal + Number(order.shipping_fee ?? 0) + salesTax);

	let sending = $state(false);
	let confirmResend = $state(false);

	let isPaidPickup = $derived(
		order.payment_status === 'paid' && order.fulfillment_method === 'pickup'
	);
	let pickupSentAt = $derived(order.shipping_address?.pickup_ready_sent_at);
	// A warning means the email went out but wasn't recorded: treat it as sent.
	let pickupSent = $derived(Boolean(pickupSentAt || form?.pickupWarning));
	let hasEmail = $derived(Boolean(order.customer_email?.includes('@')));
	let mailtoHref = $derived(
		data.pickupEmail && hasEmail
			? `mailto:${encodeURIComponent(order.customer_email).replace('%40', '@')}` +
					`?subject=${encodeURIComponent(data.pickupEmail.subject)}` +
					`&body=${encodeURIComponent(data.pickupEmail.text.replace(/\n/g, '\r\n'))}`
			: null
	);

	/** @type {import('@sveltejs/kit').SubmitFunction} */
	const submitPickup = () => {
		sending = true;
		return async ({ update }) => {
			await update();
			sending = false;
			confirmResend = false;
		};
	};

	/** @param {string} dateStr */
	function formatDate(dateStr) {
		return new Date(dateStr).toLocaleString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
	}
</script>

<svelte:head>
	<title>Order Details | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
	<div class="mb-6 flex items-center justify-between">
		<div>
			<a href="/admin/orders" class="text-sm text-brand-mid-text hover:text-brand-dark"
				>&larr; Orders</a
			>
			<h1 class="mt-1 text-3xl font-extrabold text-brand-dark">Order Detail</h1>
		</div>
		<Badge
			tone={order.payment_status === 'paid' ? 'admin-in-stock' : 'admin-sold'}
			pill
			uppercase={false}
		>
			{order.payment_status}
		</Badge>
	</div>

	<div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
		<div class="rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<h2 class="text-sm font-bold text-brand-mid-text">Customer</h2>
			<p class="mt-2 text-sm text-brand-dark">{order.customer_email}</p>
			{#if order.shipping_address?.phone}
				<p class="mt-1 text-sm text-brand-dark">
					<a href="tel:{order.shipping_address.phone}" class="underline"
						>{order.shipping_address.phone}</a
					>
				</p>
			{/if}
			<p class="mt-1 text-xs text-brand-mid-text">Ordered {formatDate(order.created_at)}</p>
		</div>

		<div class="rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<h2 class="text-sm font-bold text-brand-mid-text">Fulfillment</h2>
			<p class="mt-2 text-sm text-brand-dark">
				{order.fulfillment_method === 'ship'
					? 'Ship'
					: order.fulfillment_method === 'pickup'
						? 'Pick up in store'
						: '—'}
			</p>
			{#if order.fulfillment_method === 'ship'}
				<p class="mt-1 text-xs text-brand-mid-text">ZIP: {order.shipping_zip ?? '—'}</p>
				<p class="mt-1 text-xs text-brand-mid-text">
					Shipping fee: ${Number(order.shipping_fee ?? 0).toFixed(2)}
				</p>
			{/if}
		</div>
	</div>

	{#if isPaidPickup}
		<div class="mt-6 rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<h2 class="text-sm font-bold text-brand-mid-text">Pickup</h2>

			{#if pickupSentAt}
				<p class="mt-2 text-sm text-brand-dark" role="status">
					Pickup email sent {formatDate(pickupSentAt)}
				</p>
			{/if}
			{#if form?.pickupWarning}
				<p class="mt-2 text-sm font-medium text-red-800" role="alert">{form.pickupWarning}</p>
			{/if}
			{#if form?.pickupError}
				<p class="mt-2 text-sm font-medium text-red-800" role="alert">{form.pickupError}</p>
			{/if}

			{#if !hasEmail}
				<p class="mt-2 text-sm text-brand-dark">There's no email address on this order.</p>
			{:else if !data.emailReady}
				<p class="mt-2 text-sm text-brand-dark">Automatic email isn't set up yet.</p>
			{/if}

			<div class="mt-3 flex flex-wrap items-center gap-3">
				{#if data.emailReady && hasEmail}
					<form method="POST" action="?/pickupReady" use:enhance={submitPickup}>
						{#if !pickupSent}
							<button
								type="submit"
								disabled={sending}
								class="min-h-11 rounded-md bg-brand-action px-4 py-2 text-sm font-bold text-white hover:bg-brand-action-hover disabled:opacity-60"
							>
								{sending ? 'Sending...' : 'Email customer: ready for pickup'}
							</button>
						{:else if confirmResend}
							<input type="hidden" name="resend" value="true" />
							<div class="flex flex-wrap gap-3">
								<button
									type="submit"
									disabled={sending}
									class="min-h-11 rounded-md bg-brand-action px-4 py-2 text-sm font-bold text-white hover:bg-brand-action-hover disabled:opacity-60"
								>
									{sending ? 'Sending...' : 'Tap again to send'}
								</button>
								<button
									type="button"
									disabled={sending}
									onclick={() => (confirmResend = false)}
									class="min-h-11 px-3 text-sm text-brand-mid-text underline"
								>
									Cancel
								</button>
							</div>
						{:else}
							<button
								type="button"
								onclick={(event) => {
									// Keep this tap from submitting once the button swaps to type="submit".
									event.preventDefault();
									confirmResend = true;
								}}
								class="min-h-11 rounded-md px-4 py-2 text-sm font-bold text-brand-dark ring-1 ring-brand-light hover:bg-brand-bg"
							>
								Send again
							</button>
						{/if}
					</form>
				{:else}
					{#if !data.emailReady && mailtoHref && !pickupSent}
						<a
							href={mailtoHref}
							class="inline-flex min-h-11 items-center rounded-md px-4 py-2 text-sm font-bold text-brand-dark ring-1 ring-brand-light hover:bg-brand-bg"
						>
							Write it in your email app
						</a>
					{/if}
					{#if order.shipping_address?.phone}
						<a
							href="tel:{order.shipping_address.phone}"
							class="inline-flex min-h-11 items-center px-3 text-sm font-bold text-brand-dark underline"
						>
							Call {order.shipping_address.phone}
						</a>
					{/if}
				{/if}
			</div>
		</div>
	{/if}

	{#if order.shipping_address?.delivery_mismatch}
		{@const mm = order.shipping_address.delivery_mismatch}
		{@const quotedFee = mm.quoted_fee != null ? Number(mm.quoted_fee) : null}
		{@const addressFee = mm.address_fee != null ? Number(mm.address_fee) : null}
		<div class="mt-6 rounded-lg bg-red-50 p-4 ring-1 ring-red-200" role="alert">
			<h2 class="text-sm font-bold text-red-800">Check delivery fee before scheduling</h2>
			<p class="mt-2 text-sm text-red-900">
				Delivery was priced for ZIP {mm.quoted_zip ?? '—'}{quotedFee != null
					? ` ($${quotedFee.toFixed(2)})`
					: ''}, but the address entered at payment is in ZIP {mm.address_zip ?? '—'}.
			</p>
			<p class="mt-1 text-sm text-red-900">
				{#if addressFee != null}
					Delivery to that address costs ${addressFee.toFixed(2)}{quotedFee != null &&
					addressFee > quotedFee
						? `, $${(addressFee - quotedFee).toFixed(2)} more than was charged`
						: ''}.
				{:else}
					{mm.address_problem ?? 'That address could not be priced.'}
				{/if}
			</p>
		</div>
	{/if}

	{#if order.shipping_address?.address}
		<div class="mt-6 rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light">
			<h2 class="text-sm font-bold text-brand-mid-text">Shipping Address</h2>
			<div class="mt-2 text-sm text-brand-dark">
				{#if order.shipping_address.name}
					<p>{order.shipping_address.name}</p>
				{/if}
				{#if order.shipping_address.address}
					<p>{order.shipping_address.address.line1}</p>
					{#if order.shipping_address.address.line2}
						<p>{order.shipping_address.address.line2}</p>
					{/if}
					<p>
						{order.shipping_address.address.city}, {order.shipping_address.address.state}
						{order.shipping_address.address.postal_code}
					</p>
					<p>{order.shipping_address.address.country}</p>
				{/if}
			</div>
		</div>
	{/if}

	<div class="mt-6 overflow-hidden rounded-[var(--radius-xl)] bg-white ring-1 ring-brand-light">
		<table class="min-w-full divide-y divide-brand-light">
			<thead class="bg-brand-bg">
				<tr>
					<th scope="col" class="py-3 pr-3 pl-4 text-left text-sm font-bold text-brand-dark"
						>Item</th
					>
					<th scope="col" class="px-3 py-3 text-right text-sm font-bold text-brand-dark">Price</th>
					<th scope="col" class="px-3 py-3 text-right text-sm font-bold text-brand-dark">Qty</th>
					<th scope="col" class="py-3 pr-4 pl-3 text-right text-sm font-bold text-brand-dark"
						>Line Total</th
					>
				</tr>
			</thead>
			<tbody class="divide-y divide-brand-light">
				{#each items as item}
					<tr>
						<td class="py-3 pr-3 pl-4 text-sm text-brand-dark">{item.name}</td>
						<td class="px-3 py-3 text-right text-sm text-brand-mid-text"
							>${Number(item.price).toFixed(2)}</td
						>
						<td class="px-3 py-3 text-right text-sm text-brand-mid-text">{item.quantity}</td>
						<td class="py-3 pr-4 pl-3 text-right text-sm font-medium text-brand-dark">
							${(Number(item.price) * Number(item.quantity)).toFixed(2)}
						</td>
					</tr>
				{/each}
			</tbody>
			<tfoot class="bg-brand-bg">
				{#if order.fulfillment_method === 'ship' && order.shipping_fee}
					<tr>
						<td colspan="3" class="py-2 pr-3 pl-4 text-right text-sm text-brand-mid-text"
							>Subtotal</td
						>
						<td class="py-2 pr-4 pl-3 text-right text-sm text-brand-mid-text"
							>${itemsTotal.toFixed(2)}</td
						>
					</tr>
					<tr>
						<td colspan="3" class="py-2 pr-3 pl-4 text-right text-sm text-brand-mid-text"
							>Shipping</td
						>
						<td class="py-2 pr-4 pl-3 text-right text-sm text-brand-mid-text">
							${Number(order.shipping_fee).toFixed(2)}
						</td>
					</tr>
				{/if}
				{#if salesTax > 0}
					<tr>
						<td colspan="3" class="py-2 pr-3 pl-4 text-right text-sm text-brand-mid-text"
							>Sales tax</td
						>
						<td class="py-2 pr-4 pl-3 text-right text-sm text-brand-mid-text"
							>${salesTax.toFixed(2)}</td
						>
					</tr>
				{/if}
				<tr>
					<td colspan="3" class="py-3 pr-3 pl-4 text-right text-sm font-bold text-brand-dark"
						>Total</td
					>
					<td class="py-3 pr-4 pl-3 text-right text-sm font-bold text-brand-dark">
						${grandTotal.toFixed(2)}
					</td>
				</tr>
			</tfoot>
		</table>
	</div>

	<p class="mt-4 text-xs text-brand-mid-text">Stripe session: {order.stripe_session_id}</p>
</div>
