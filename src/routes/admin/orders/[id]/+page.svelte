<!-- Admin Order Detail -->
<script>
	import { enhance } from '$app/forms';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import { outlineButton, panel, primaryButton } from '$lib/components/admin/styles.js';
	import { orderStatus } from '$lib/utils/orderStatus.js';

	let { data, form } = $props();

	let order = $derived(data.order);
	let items = $derived(/** @type {any[]} */ (order.items ?? []));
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

	let phone = $derived(order.shipping_address?.phone);
	let address = $derived(order.shipping_address?.address);
	let number = $derived(order.id.slice(0, 8).toUpperCase());

	let status = $derived(
		orderStatus(
			pickupSent && !pickupSentAt
				? { ...order, shipping_address: { ...order.shipping_address, pickup_ready_sent_at: true } }
				: order
		)
	);
	let confirmationSentAt = $derived(order.shipping_address?.confirmation_sent_at);
	let doneAt = $derived(order.shipping_address?.completed_at);
	let savingDone = $state(false);

	/** @param {unknown} amount */
	const money = (amount) => `$${Number(amount).toFixed(2)}`;

	/** Store time, whatever the server or phone is set to. @param {string} dateStr */
	function formatDate(dateStr) {
		return new Date(dateStr).toLocaleString('en-US', {
			timeZone: 'America/Indiana/Indianapolis',
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
	}
</script>

<svelte:head>
	<title>Order #{number} | Admin | Henry's Liquidation Store</title>
</svelte:head>

{#snippet pill()}
	<StatusPill tone={status.tone}>{status.text}</StatusPill>
{/snippet}

<div class="max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title="Order #{number}"
		back={{ href: '/admin/orders', label: 'Orders' }}
		actions={pill}
	/>

	<div class="space-y-4">
		{#if order.shipping_address?.delivery_mismatch}
			{@const mm = order.shipping_address.delivery_mismatch}
			{@const quotedFee = mm.quoted_fee != null ? Number(mm.quoted_fee) : null}
			{@const addressFee = mm.address_fee != null ? Number(mm.address_fee) : null}
			<Notice tone="error" class="!mb-0">
				<h2 class="font-bold">Check delivery fee before scheduling</h2>
				<p class="mt-2">
					Delivery was priced for ZIP {mm.quoted_zip ?? 'unknown'}{quotedFee != null
						? ` ($${quotedFee.toFixed(2)})`
						: ''}, but the address entered at payment is in ZIP {mm.address_zip ?? 'unknown'}.
				</p>
				<p class="mt-1">
					{#if addressFee != null}
						Delivery to that address costs ${addressFee.toFixed(2)}{quotedFee != null &&
						addressFee > quotedFee
							? `, $${(addressFee - quotedFee).toFixed(2)} more than was charged`
							: ''}.
					{:else}
						{mm.address_problem ?? 'That address could not be priced.'}
					{/if}
				</p>
			</Notice>
		{/if}

		<section class={panel} aria-label="Summary">
			<dl class="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2">
				<dt class="text-brand-mid-text">Ordered</dt>
				<dd class="text-brand-dark">{formatDate(order.created_at)}</dd>
				<dt class="text-brand-mid-text">Method</dt>
				<dd class="text-brand-dark">
					{order.fulfillment_method === 'ship'
						? 'Delivery'
						: order.fulfillment_method === 'pickup'
							? 'Pick up in store'
							: 'Not recorded'}
				</dd>
				<dt class="text-brand-mid-text">Total paid</dt>
				<dd class="font-semibold text-brand-red tabular-nums">{money(grandTotal)}</dd>
				{#if order.payment_status === 'paid'}
					<dt class="text-brand-mid-text">Confirmation</dt>
					<dd class="text-brand-dark">
						{confirmationSentAt ? `Emailed ${formatDate(confirmationSentAt)}` : 'Not emailed'}
					</dd>
				{/if}
				{#if doneAt}
					<dt class="text-brand-mid-text">Done</dt>
					<dd class="text-brand-dark">{formatDate(doneAt)}</dd>
				{/if}
			</dl>
			{#if order.payment_status === 'paid'}
				<form
					method="POST"
					action="?/setDone"
					class="mt-4 max-w-md"
					use:enhance={() => {
						savingDone = true;
						return async ({ update }) => {
							await update();
							savingDone = false;
						};
					}}
				>
					<input type="hidden" name="done" value={doneAt ? 'false' : 'true'} />
					<button type="submit" disabled={savingDone} class="{outlineButton} w-full">
						{#if doneAt}
							Move back to open orders
						{:else}
							{order.fulfillment_method === 'ship' ? 'Mark as delivered' : 'Mark as picked up'}
						{/if}
					</button>
				</form>
				{#if form?.doneError}
					<p class="mt-2 font-semibold text-red-700" role="alert">{form.doneError}</p>
				{/if}
			{/if}
		</section>

		{#if isPaidPickup}
			<section class={panel}>
				<h2 class="text-lg font-bold text-brand-dark">Pickup</h2>

				{#if pickupSentAt}
					<p class="mt-2 text-brand-dark" role="status">
						Pickup email sent {formatDate(pickupSentAt)}
					</p>
				{/if}
				{#if form?.pickupWarning}
					<p class="mt-2 font-semibold text-red-700" role="alert">{form.pickupWarning}</p>
				{/if}
				{#if form?.pickupError}
					<p class="mt-2 font-semibold text-red-700" role="alert">{form.pickupError}</p>
				{/if}

				{#if !hasEmail}
					<p class="mt-2 text-brand-dark">There's no email address on this order.</p>
				{:else if !data.emailReady}
					<p class="mt-2 text-brand-dark">Automatic email isn't set up yet.</p>
				{/if}

				<div class="mt-3 grid max-w-md gap-2">
					{#if data.emailReady && hasEmail}
						<form method="POST" action="?/pickupReady" use:enhance={submitPickup}>
							{#if !pickupSent}
								<button type="submit" disabled={sending} class="{primaryButton} w-full">
									{sending ? 'Sending...' : 'Email customer: ready for pickup'}
								</button>
							{:else if confirmResend}
								<input type="hidden" name="resend" value="true" />
								<div class="grid grid-cols-2 gap-2">
									<button type="submit" disabled={sending} class={primaryButton}>
										{sending ? 'Sending...' : 'Tap again to send'}
									</button>
									<button
										type="button"
										disabled={sending}
										onclick={() => (confirmResend = false)}
										class={outlineButton}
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
									class="{outlineButton} w-full"
								>
									Send again
								</button>
							{/if}
						</form>
					{:else}
						{#if !data.emailReady && mailtoHref && !pickupSent}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
							<a href={mailtoHref} class={primaryButton}>Write it in your email app</a>
						{/if}
						{#if phone}
							<a href="tel:{phone}" class={outlineButton}>Call {phone}</a>
						{/if}
					{/if}
				</div>
			</section>
		{/if}

		<section class={panel}>
			<h2 class="text-lg font-bold text-brand-dark">Customer</h2>
			{#if order.shipping_address?.name}
				<p class="mt-2 text-brand-dark">{order.shipping_address.name}</p>
			{/if}
			<p class="mt-1 break-all text-brand-dark">{hasEmail ? order.customer_email : 'No email'}</p>
			<p class="text-brand-dark">{phone ?? 'No phone number'}</p>
			{#if phone || hasEmail}
				<div class="mt-3 grid max-w-md auto-cols-fr grid-flow-col gap-2">
					{#if phone}
						<a href="tel:{phone}" class={outlineButton}>Call</a>
					{/if}
					{#if hasEmail}
						<a href="mailto:{order.customer_email}" class={outlineButton}>Email</a>
					{/if}
				</div>
			{/if}

			{#if address || order.fulfillment_method === 'ship'}
				<h3 class="mt-5 font-semibold text-brand-dark">Delivery address</h3>
				{#if address}
					<address class="mt-1 text-brand-dark not-italic">
						{address.line1}<br />
						{#if address.line2}{address.line2}<br />{/if}
						{address.city}, {address.state}
						{address.postal_code}<br />
						{address.country}
					</address>
				{:else}
					<p class="mt-1 text-brand-dark">
						No address on this order. ZIP {order.shipping_zip ?? 'unknown'}.
					</p>
				{/if}
			{/if}
		</section>

		<section class={panel}>
			<h2 class="text-lg font-bold text-brand-dark">Items</h2>
			<ul class="mt-2 divide-y divide-brand-light border-b border-brand-light">
				{#each items as item, i (i)}
					<li class="flex items-start justify-between gap-4 py-3">
						<div class="min-w-0">
							<p class="font-semibold break-words text-brand-dark">{item.name}</p>
							<p class="text-sm text-brand-mid-text">
								{item.color ? `${item.color}, ` : ''}{item.quantity} × {money(item.price)}
							</p>
						</div>
						<p class="text-brand-dark tabular-nums">
							{money(Number(item.price) * Number(item.quantity))}
						</p>
					</li>
				{/each}
			</ul>
			<dl class="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-right tabular-nums">
				{#if (order.fulfillment_method === 'ship' && order.shipping_fee) || salesTax > 0}
					<dt class="text-left text-brand-mid-text">Subtotal</dt>
					<dd class="text-brand-dark">{money(itemsTotal)}</dd>
				{/if}
				{#if order.fulfillment_method === 'ship' && order.shipping_fee}
					<dt class="text-left text-brand-mid-text">Delivery fee</dt>
					<dd class="text-brand-dark">{money(order.shipping_fee)}</dd>
				{/if}
				{#if salesTax > 0}
					<dt class="text-left text-brand-mid-text">Sales tax</dt>
					<dd class="text-brand-dark">{money(salesTax)}</dd>
				{/if}
				<dt class="text-left font-bold text-brand-dark">Total</dt>
				<dd class="font-bold text-brand-red">{money(grandTotal)}</dd>
			</dl>
		</section>
	</div>

	{#if order.stripe_session_id}
		<p class="mt-4 text-sm break-all text-brand-mid-text">
			Stripe session: {order.stripe_session_id}
		</p>
	{/if}
</div>
