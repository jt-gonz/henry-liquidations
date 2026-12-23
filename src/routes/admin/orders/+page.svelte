<!-- Admin Orders -->
<script>
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import { outlineButton, panel } from '$lib/components/admin/styles.js';
	import { orderStatus } from '$lib/utils/orderStatus.js';

	let { data } = $props();

	/** @type {any[]} */
	let orders = $derived(data.orders ?? []);
	let status = $derived(data.status ?? 'all');
	let currentPage = $derived(data.page ?? 1);
	let totalPages = $derived(data.totalPages ?? 1);
	let totalCount = $derived(data.totalCount ?? 0);

	const filters = [
		{ value: 'all', text: 'All' },
		{ value: 'todo', text: 'Needs action' },
		{ value: 'ready', text: 'Ready for pickup' }
	];

	/** @param {string} value @param {number} [pageNumber] */
	function href(value, pageNumber = 1) {
		const query = [
			value === 'all' ? '' : `status=${value}`,
			pageNumber > 1 ? `page=${pageNumber}` : ''
		]
			.filter(Boolean)
			.join('&');
		return `${resolve('/admin/orders')}${query ? `?${query}` : ''}`;
	}

	/** What the customer paid, matching the order page. @param {any} order */
	const orderTotal = (order) =>
		(order.items ?? []).reduce(
			(/** @type {number} */ sum, /** @type {any} */ item) =>
				sum + Number(item.price) * Number(item.quantity),
			0
		) +
		Number(order.shipping_fee ?? 0) +
		Number(order.shipping_address?.sales_tax ?? 0);

	/** Store time, whatever the server or phone is set to. @param {string} date */
	const formatDate = (date) =>
		new Date(date).toLocaleString('en-US', {
			timeZone: 'America/Indiana/Indianapolis',
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});

	/** @param {any} order */
	const method = (order) =>
		order.fulfillment_method === 'ship'
			? 'Delivery'
			: order.fulfillment_method === 'pickup'
				? 'Pickup'
				: '';

	/** @param {any} order */
	const customer = (order) =>
		order.shipping_address?.name ||
		(order.customer_email?.includes('@') ? order.customer_email : 'No email');
</script>

<svelte:head>
	<title>Orders | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader title="Orders" />

	<nav aria-label="Filter orders" class="grid max-w-xl grid-cols-[1fr_1.4fr_1.7fr] gap-1.5">
		{#each filters as filter (filter.value)}
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={href(filter.value)}
				data-sveltekit-replacestate
				aria-current={status === filter.value ? 'page' : undefined}
				class="flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border px-1 text-center text-[0.95rem] font-semibold whitespace-nowrap {status ===
				filter.value
					? 'border-brand-dark bg-brand-dark text-white'
					: 'border-brand-mid bg-white text-brand-dark hover:border-brand-dark'}">{filter.text}</a
			>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/each}
	</nav>

	{#if data.loadFailed}
		<Notice tone="error" class="mt-4">The orders didn't load. Reload the page to try again.</Notice>
	{:else}
		<p class="mt-4 mb-2 text-sm text-brand-mid-text">
			{totalCount}
			{totalCount === 1 ? 'order' : 'orders'}
		</p>

		{#if orders.length === 0}
			<div class="{panel} text-center">
				<p class="text-brand-dark">
					{status === 'todo'
						? 'Nothing needs action right now.'
						: status === 'ready'
							? 'No orders are waiting for pickup.'
							: 'No orders yet.'}
				</p>
				{#if status !== 'all' || currentPage > 1}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a href={href('all')} class="{outlineButton} mt-4">See all orders</a>
				{/if}
			</div>
		{:else}
			<div class="@container">
				<ul
					class="divide-y divide-brand-light overflow-hidden rounded-[var(--radius-xl)] border border-brand-light bg-white"
				>
					{#each orders as order (order.id)}
						{@const state = orderStatus(order)}
						<li>
							<a
								href={resolve('/admin/orders/[id]', { id: order.id })}
								class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-l-4 py-3 pr-4 pl-3 hover:bg-brand-bg @3xl:grid-cols-[6.5rem_minmax(0,1fr)_11rem_4.5rem_10rem_6rem] {state.tone ===
								'warn'
									? 'border-l-amber-500'
									: 'border-l-transparent'}"
							>
								<span
									class="order-3 text-sm text-brand-mid-text tabular-nums @3xl:order-1 @3xl:text-[0.95rem]"
									>#{order.id.slice(0, 8).toUpperCase()}</span
								>
								<span class="order-1 truncate font-semibold text-brand-dark @3xl:order-2"
									>{customer(order)}</span
								>
								<span
									class="order-5 col-span-2 text-sm text-brand-mid-text @3xl:order-3 @3xl:col-span-1"
								>
									{formatDate(order.created_at)}<span class="@3xl:hidden"
										>{method(order) ? `, ${method(order).toLowerCase()}` : ''}</span
									>
								</span>
								<span class="order-4 hidden text-sm text-brand-mid-text @3xl:block"
									>{method(order)}</span
								>
								<span class="order-4 justify-self-end @3xl:order-5 @3xl:justify-self-start">
									<StatusPill tone={state.tone}>{state.text}</StatusPill>
								</span>
								<span
									class="order-2 text-right font-semibold text-brand-red tabular-nums @3xl:order-6"
									>${orderTotal(order).toFixed(2)}</span
								>
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if totalPages > 1}
			<nav aria-label="Pages" class="mt-4 flex items-center justify-between gap-3">
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				{#if currentPage > 1}
					<a href={href(status, currentPage - 1)} class="{outlineButton} w-24">Newer</a>
				{:else}
					<span class="w-24"></span>
				{/if}
				<span class="text-sm text-brand-mid-text">Page {currentPage} of {totalPages}</span>
				{#if currentPage < totalPages}
					<a href={href(status, currentPage + 1)} class="{outlineButton} w-24">Older</a>
				{:else}
					<span class="w-24"></span>
				{/if}
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</nav>
		{/if}
	{/if}
</div>
