<!-- Admin Overview: what needs doing, then traffic and sales. -->
<script>
	import { resolve } from '$app/paths';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import { panel } from '$lib/components/admin/styles.js';

	let { data } = $props();

	/** @type {any} */
	let stats = $derived(/** @type {any} */ (data).stats);
	/** @type {{ orders: number | null, chats: number | null, low: number | null, sold: number | null }} */
	let counts = $derived(/** @type {any} */ (data).attention);

	const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
	const number = new Intl.NumberFormat('en-US');

	/** @param {number} n */
	function fmtCurrency(n) {
		return currency.format(n ?? 0);
	}

	/** @param {number} n */
	function fmtNumber(n) {
		return number.format(n ?? 0);
	}

	/** @param {string} isoDate e.g. 2026-08-14 */
	function fmtShortDate(isoDate) {
		const [, month, day] = isoDate.split('-');
		return `${Number(month)}/${Number(day)}`;
	}

	let attention = $derived(
		[
			{
				path: '/admin/orders',
				query: '?status=todo',
				count: counts.orders,
				one: 'order to get ready or deliver',
				many: 'orders to get ready or deliver',
				note: 'Open an order and mark it done when it is finished.',
				failed: 'Could not load the number of open orders.'
			},
			{
				path: '/admin/chats',
				query: '?view=waiting',
				count: counts.chats,
				one: 'chat customer who wants a person',
				many: 'chat customers who want a person',
				note: '',
				failed: 'Could not load the number of waiting chats.'
			},
			{
				path: '/admin/inventory',
				query: '?stock=low',
				count: counts.low,
				one: 'product low in stock',
				many: 'products low in stock',
				note: '1 to 3 left.',
				failed: 'Could not load the number of products low in stock.'
			},
			{
				path: '/admin/inventory',
				query: '?stock=sold',
				count: counts.sold,
				one: 'product sold out',
				many: 'products sold out',
				note: '',
				failed: 'Could not load the number of sold out products.'
			}
		].filter((row) => row.count !== 0)
	);

	let tiles = $derived([
		{
			name: 'Visitors',
			value: fmtNumber(stats.traffic.uniqueVisitors30d),
			week: fmtNumber(stats.traffic.uniqueVisitors7d),
			note: 'Different people who visited the store.'
		},
		{
			name: 'Page views',
			value: fmtNumber(stats.traffic.pageViews30d),
			week: fmtNumber(stats.traffic.pageViews7d),
			note: 'Pages opened, including repeat visits.'
		},
		{
			name: 'Online sales',
			value: fmtCurrency(stats.orders.revenue30d),
			week: fmtCurrency(stats.orders.revenue7d),
			note: 'Money from items in paid orders.'
		},
		{
			name: 'Orders',
			value: fmtNumber(stats.orders.orders30d),
			week: fmtNumber(stats.orders.orders7d),
			note: 'Paid online orders.'
		},
		{
			name: 'Average order',
			value: fmtCurrency(stats.orders.avgOrderValue30d),
			week: '',
			note: 'What one order comes to, on average.'
		},
		{
			name: 'Visitors who ordered',
			value: `${stats.conversionRate30d.toFixed(1)}%`,
			week: '',
			note: 'Orders compared with visitors.'
		}
	]);

	let charts = $derived([
		chartOf(
			'Page views per day',
			(stats.traffic.dailyViews ?? []).map((/** @type {any} */ d) => ({
				date: d.date,
				value: d.count,
				text: `${fmtNumber(d.count)} views`
			}))
		),
		chartOf(
			'Sales per day',
			(stats.orders.dailyRevenue ?? []).map((/** @type {any} */ d) => ({
				date: d.date,
				value: d.total,
				text: fmtCurrency(d.total)
			}))
		)
	]);

	/** Adds the tallest bar, so each chart has a number to read it against.
	 * @param {string} title
	 * @param {{ date: string, value: number, text: string }[]} bars */
	function chartOf(title, bars) {
		const top = bars.reduce((a, b) => (b.value > a.value ? b : a), bars[0]);
		return { title, bars, top, max: Math.max(1, top?.value ?? 0) };
	}

	/** Show a date label under the first, middle, and last bar only, to avoid crowding. */
	function isLabeledIndex(/** @type {number} */ i, /** @type {number} */ len) {
		return i === 0 || i === len - 1 || i === Math.floor(len / 2);
	}
</script>

<svelte:head>
	<title>Overview | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader title="Overview" />

	<section class={panel} aria-labelledby="attention-title">
		<h2 id="attention-title" class="text-lg font-bold">Needs attention</h2>
		{#if attention.length === 0}
			<p class="mt-2 text-brand-mid-text">Nothing needs attention.</p>
		{:else}
			<ul class="mt-2 divide-y divide-brand-light">
				{#each attention as row (row.path + row.query)}
					<li>
						{#if row.count === null}
							<p class="py-3 text-red-700" role="alert">
								{row.failed} Reload the page to try again.
							</p>
						{:else}
							<a
								href="{resolve(/** @type {'/admin/orders'} */ (row.path))}{row.query}"
								class="group grid min-h-14 grid-cols-[3rem_1fr_auto] items-center gap-x-3 py-2"
							>
								<span class="text-right text-2xl font-bold tabular-nums">
									{fmtNumber(row.count)}
								</span>
								<span>
									<span class="block font-semibold">{row.count === 1 ? row.one : row.many}</span>
									{#if row.note}
										<span class="block text-sm text-brand-mid-text">{row.note}</span>
									{/if}
								</span>
								<span
									class="text-sm font-semibold underline underline-offset-2 group-hover:text-brand-red"
									>View</span
								>
							</a>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<h2 class="mt-8 mb-3 text-lg font-bold">Last 30 days</h2>
	<dl class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
		{#each tiles as tile (tile.name)}
			<div class="{panel} flex flex-col">
				<dt class="text-sm font-semibold">{tile.name}</dt>
				<dd class="mt-1 text-2xl font-bold tabular-nums">{tile.value}</dd>
				{#if tile.week}
					<dd class="text-sm text-brand-mid-text tabular-nums">Last 7 days: {tile.week}</dd>
				{/if}
				<dd class="mt-2 text-sm text-brand-mid-text">{tile.note}</dd>
			</div>
		{/each}
	</dl>

	<div class="mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-2">
		{#each charts as chart (chart.title)}
			<section class={panel}>
				<h2 class="font-bold">{chart.title}, last 14 days</h2>
				<p class="mt-1 text-sm text-brand-mid-text tabular-nums">
					{(chart.top?.value ?? 0) > 0
						? `Best day: ${fmtShortDate(chart.top.date)}, ${chart.top.text}`
						: 'Nothing recorded yet.'}
				</p>
				<div class="mt-4 flex h-32 gap-1">
					{#each chart.bars as bar, i (bar.date)}
						<div class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
							<div class="flex w-full flex-1 items-end">
								<div
									class="w-full rounded-t-sm bg-brand-dark hover:bg-brand-red"
									style="height: {Math.max(2, (bar.value / chart.max) * 100)}%"
									title="{bar.date}: {bar.text}"
								></div>
							</div>
							<!-- Edge labels grow inwards so they don't widen their bar. -->
							<span
								class="flex h-4 w-full text-xs whitespace-nowrap text-brand-mid-text tabular-nums {i ===
								0
									? 'justify-start'
									: i === chart.bars.length - 1
										? 'justify-end'
										: 'justify-center'}"
							>
								{isLabeledIndex(i, chart.bars.length) ? fmtShortDate(bar.date) : ''}
							</span>
						</div>
					{/each}
				</div>
			</section>
		{/each}

		<section class={panel}>
			<h2 class="font-bold">Most viewed pages, last 30 days</h2>
			{#if stats.traffic.topPages.length === 0}
				<p class="mt-2 text-brand-mid-text">No visits recorded yet.</p>
			{:else}
				<table class="mt-3 w-full table-fixed text-sm">
					<thead class="text-left text-brand-mid-text">
						<tr>
							<th scope="col" class="pb-2 font-semibold">Page</th>
							<th scope="col" class="w-20 pb-2 text-right font-semibold">Views</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-brand-light border-t border-brand-light">
						{#each stats.traffic.topPages as page (page.path)}
							<tr>
								<td class="py-2.5 pr-3 break-words">
									{page.path === '/' ? 'Home page (/)' : page.path}
								</td>
								<td class="py-2.5 text-right tabular-nums">{fmtNumber(page.count)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>

		<section class={panel}>
			<h2 class="font-bold">Best selling products, last 30 days</h2>
			{#if stats.orders.topProducts.length === 0}
				<p class="mt-2 text-brand-mid-text">No sales recorded yet.</p>
			{:else}
				<table class="mt-3 w-full table-fixed text-sm">
					<thead class="text-left text-brand-mid-text">
						<tr>
							<th scope="col" class="pb-2 font-semibold">Product</th>
							<th scope="col" class="w-14 pb-2 text-right font-semibold">Sold</th>
							<th scope="col" class="w-28 pb-2 text-right font-semibold">Sales</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-brand-light border-t border-brand-light">
						{#each stats.orders.topProducts as product (product.name)}
							<tr>
								<td class="py-2.5 pr-3 break-words">{product.name}</td>
								<td class="py-2.5 text-right tabular-nums">{fmtNumber(product.quantity)}</td>
								<td class="py-2.5 text-right tabular-nums">{fmtCurrency(product.revenue)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>
	</div>
</div>
