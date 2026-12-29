<!-- Admin: products left in carts, and each unfinished cart. -->
<script>
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import { panel } from '$lib/components/admin/styles.js';
	import { imageUrl } from '$lib/utils/image.js';
	import { formatPrice } from '$lib/utils/price.js';

	let { data } = $props();
	/** @type {{ products: any[], carts: any[] } | null} */
	let report = $derived(/** @type {any} */ (data).report);
	let days = $derived(/** @type {any} */ (data).days);

	const when = new Intl.DateTimeFormat('en-US', {
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'America/Indiana/Indianapolis'
	});

	/** @param {number} n @param {string} one @param {string} many */
	const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

	/** @param {any} cart */
	function lastStep(cart) {
		const fee =
			cart.deliveryFee === null ? '' : `saw ${formatPrice(cart.deliveryFee)} for delivery`;
		if (cart.toPayment) return `Went to the payment page${fee ? `, ${fee}` : ''}`;
		return fee ? `Stopped after they ${fee}` : 'Added to cart';
	}
</script>

<svelte:head>
	<title>Carts | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title="Carts"
		note="What shoppers added to their carts but have not bought, last {days} days."
	/>

	{#if !report}
		<Notice tone="error">Could not load the carts. Reload the page to try again.</Notice>
	{:else if report.products.length === 0}
		<div class={panel}>
			<p class="font-semibold">Nothing here yet</p>
			<p class="mt-1 text-brand-mid-text">
				When a shopper adds something to their cart and does not buy it, it will show here.
			</p>
		</div>
	{:else}
		<section class={panel} aria-labelledby="products-title">
			<h2 id="products-title" class="text-lg font-bold">Products not bought</h2>
			<ul class="mt-2 divide-y divide-brand-light">
				{#each report.products as p (p.id)}
					<li class="flex gap-3 py-3">
						{#if p.image}
							<img
								src={imageUrl(p.image, 192)}
								alt=""
								loading="lazy"
								class="h-16 w-16 shrink-0 rounded-[var(--radius-md)] bg-brand-bg object-cover"
							/>
						{:else}
							<div class="h-16 w-16 shrink-0 rounded-[var(--radius-md)] bg-brand-bg"></div>
						{/if}
						<div class="min-w-0 flex-1">
							<a
								href={resolve('/admin/edit/[id]', { id: p.id })}
								class="font-semibold break-words underline-offset-2 hover:underline">{p.name}</a
							>
							<p class="text-sm text-brand-mid-text tabular-nums">
								{formatPrice(p.price)}{p.inStock ? '' : ', sold out'}
							</p>
							<p class="mt-1 text-sm tabular-nums">
								{[
									p.waiting && `Still in ${count(p.waiting, 'cart', 'carts')}`,
									p.removed && `Removed from ${count(p.removed, 'cart', 'carts')}`,
									p.toPayment && `${p.toPayment} got to the payment page`,
									p.bought && `${p.bought} bought`
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
						</div>
					</li>
				{/each}
			</ul>
		</section>

		<h2 class="mt-8 mb-3 text-lg font-bold">
			Unfinished carts
			<span class="font-normal text-brand-mid-text tabular-nums">({report.carts.length})</span>
		</h2>
		<div class={panel}>
			{#if report.carts.length === 0}
				<p class="text-brand-mid-text">No one has items waiting in a cart.</p>
			{:else}
				<ul class="divide-y divide-brand-light">
					{#each report.carts as cart, i (i)}
						<li class="py-4 first:pt-0 last:pb-0">
							<div class="flex flex-wrap items-baseline justify-between gap-x-4">
								<p class="font-semibold">{lastStep(cart)}</p>
								<p class="text-sm text-brand-mid-text tabular-nums">
									{when.format(new Date(cart.lastAt))}
								</p>
							</div>
							<ul class="mt-1">
								{#each cart.items as item (item.id)}
									<li class="break-words">
										{item.quantity > 1 ? `${item.quantity} × ` : ''}{item.name}
										<span class="text-brand-mid-text tabular-nums">{formatPrice(item.price)}</span>
									</li>
								{/each}
							</ul>
							{#if cart.items.length > 1 || cart.items[0].quantity > 1}
								<p class="mt-1 font-semibold tabular-nums">
									{formatPrice(cart.total)} before delivery and tax
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>
