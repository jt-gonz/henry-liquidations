<script>
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/stores';
	import { track } from '@vercel/analytics';

	let { data, children } = $props();
	let path = $derived($page.url.pathname);

	// Track admin access
	onMount(() => {
		if (data.user?.email) {
			track('admin_access', {
				admin_email: data.user.email,
				timestamp: new Date().toISOString()
			});
		}
	});

	const links = [
		{
			href: '/admin/analytics',
			label: 'Overview',
			icon: 'M15.5 2A1.5 1.5 0 0014 3.5v13a1.5 1.5 0 001.5 1.5h1a1.5 1.5 0 001.5-1.5v-13A1.5 1.5 0 0016.5 2h-1zM9.5 6A1.5 1.5 0 008 7.5v9A1.5 1.5 0 009.5 18h1a1.5 1.5 0 001.5-1.5v-9A1.5 1.5 0 0010.5 6h-1zM3.5 10A1.5 1.5 0 002 11.5v5A1.5 1.5 0 003.5 18h1A1.5 1.5 0 006 16.5v-5A1.5 1.5 0 004.5 10h-1z'
		},
		{
			href: '/admin/inventory',
			label: 'Inventory',
			icon: 'M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z'
		},
		{
			href: '/admin/orders',
			label: 'Orders',
			icon: 'M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4zM2 9v5a2 2 0 002 2h12a2 2 0 002-2V9H2zm3 3a1 1 0 011-1h4a1 1 0 110 2H6a1 1 0 01-1-1z'
		},
		{
			href: '/admin/carts',
			label: 'Carts',
			icon: 'M3 1a1 1 0 000 2h1.22l.305 1.222 1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zm13 15.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z'
		},
		{
			href: '/admin/add',
			label: 'Add product',
			icon: 'M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z'
		},
		{
			href: '/admin/photo-inbox',
			label: 'Photo inbox',
			icon: 'M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z'
		},
		{
			href: '/admin/categories',
			label: 'Categories',
			icon: 'M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z'
		},
		{
			href: '/admin/shipping-rates',
			label: 'Delivery rates',
			icon: 'M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM18.5 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0h4.1a2.5 2.5 0 014.9 0H19a1 1 0 001-1v-4.586a1 1 0 00-.293-.707l-3.414-3.414A1 1 0 0015.586 6H14V5a1 1 0 00-1-1H3z'
		},
		{
			href: '/admin/quotes',
			label: 'Quotes',
			icon: 'M18 13V5a2 2 0 00-2-2H4a2 2 0 00-2 2v8a2 2 0 002 2h3l3 3 3-3h3a2 2 0 002-2z'
		}
	];

	// Order and product pages belong to the list they were opened from.
	/** @param {string} href */
	const isCurrent = (href) =>
		path === href ||
		path.startsWith(`${href}/`) ||
		(href === '/admin/inventory' && path.startsWith('/admin/edit/'));

	/** @type {HTMLElement | undefined} */
	let tabs = $state();
	// Phones: the row of tabs scrolls, so bring the current one into view.
	$effect(() => {
		path;
		const current = /** @type {HTMLElement | null | undefined} */ (
			tabs?.querySelector('[aria-current]')
		);
		// Centred, so the tabs on either side show that the row scrolls.
		if (tabs && current) {
			tabs.scrollLeft = current.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2;
		}
	});
</script>

{#if data.onlinePayments === false}
	<div role="alert" class="border-b-4 border-red-700 bg-red-50 px-4 py-4 text-red-900 sm:px-6">
		<p class="text-base font-bold">
			The store is in Stripe test mode and cannot take real payments.
		</p>
		<p class="mt-1 text-sm">
			In Vercel's Production environment settings, set STRIPE_SECRET_KEY to the live key, then
			redeploy. STRIPE_WEBHOOK_SECRET also needs the signing secret of the live mode webhook.
		</p>
	</div>
{/if}

{#snippet icon(/** @type {string} */ d)}
	<svg class="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
		<path fill-rule="evenodd" clip-rule="evenodd" {d} />
	</svg>
{/snippet}

<!-- Phones: every section one tap away, in the red band of the store sign. -->
<nav
	bind:this={tabs}
	aria-label="Admin"
	class="relative flex gap-1 overflow-x-auto bg-brand-red px-2 py-1.5 text-white [scrollbar-width:none] lg:hidden"
>
	{#each links as link (link.href)}
		<a
			href={resolve(/** @type {'/admin/orders'} */ (link.href))}
			aria-current={isCurrent(link.href) ? 'page' : undefined}
			class="flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] px-3 text-[0.95rem] font-semibold focus-visible:!-outline-offset-4 {isCurrent(
				link.href
			)
				? 'bg-white text-brand-dark'
				: 'focus-visible:!outline-white'}">{link.label}</a
		>
	{/each}
</nav>

<div class="mx-auto flex min-h-[80vh] max-w-7xl flex-col lg:flex-row">
	<aside class="hidden w-60 shrink-0 border-r border-brand-light px-4 py-6 lg:block">
		<nav aria-label="Admin" class="space-y-1">
			{#each links as link (link.href)}
				<a
					href={resolve(/** @type {'/admin/orders'} */ (link.href))}
					aria-current={isCurrent(link.href) ? 'page' : undefined}
					class="flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 font-semibold {isCurrent(
						link.href
					)
						? 'bg-brand-red text-white'
						: 'text-brand-dark hover:bg-brand-bg'}"
				>
					{@render icon(link.icon)}
					{link.label}
				</a>
			{/each}
		</nav>
		<div class="mt-8 border-t border-brand-light px-3 pt-6">{@render account()}</div>
	</aside>

	<div class="min-w-0 flex-1">
		{@render children()}
	</div>

	<div class="border-t border-brand-light px-4 py-6 lg:hidden">{@render account()}</div>
</div>

{#snippet account()}
	{#if data.user?.email}
		<p class="truncate text-sm text-brand-mid-text">Signed in as {data.user.email}</p>
	{/if}
	<form method="POST" action="/login?/logout">
		<button
			type="submit"
			class="min-h-11 font-semibold text-brand-dark underline underline-offset-2 hover:text-brand-red"
			>Sign out</button
		>
	</form>
{/snippet}
