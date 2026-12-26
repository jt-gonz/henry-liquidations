<script>
	import { cart } from '$lib/stores/cart.js';
	import { page } from '$app/stores';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import Logo from '$lib/components/Logo.svelte';
	import StoreStatus from '$lib/components/StoreStatus.svelte';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';
	import { BUILT_IN_SHELVES } from '$lib/constants/shop.js';

	let itemCount = $derived($cart.reduce((sum, item) => sum + item.quantity, 0));
	let path = $derived($page.url.pathname);
	let isAdminPage = $derived(path.startsWith('/admin'));
	let isShopPage = $derived(path === '/shop' || path.startsWith('/shop/'));
	let isAdmin = $derived(!!$page.data?.isAdmin);
	let searchValue = $state('');

	let links = $derived([
		{ href: '/shop', label: 'Shop all' },
		...BUILT_IN_SHELVES.map((s) => ({ href: `/shop/${s.slug}`, label: s.label })),
		.../** @type {{ slug: string, label: string }[]} */ ($page.data?.navCategories ?? []).map(
			(c) => ({ href: `/shop/${c.slug}`, label: c.label })
		),
		{ href: '/delivery', label: 'Delivery & setup' }
	]);

	const iconButton =
		'flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors hover:bg-brand-bg';
</script>

<a
	href="#main"
	class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-md focus:bg-white focus:px-4 focus:py-3 focus:font-semibold"
	>Skip to content</a
>

<!-- Laid out like the sign on the store: black on white, then a red band. -->
<nav
	aria-label="Main"
	class="sticky top-0 z-[100] border-b-4 border-brand-red bg-white text-brand-dark"
>
	<div class="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:h-20 sm:gap-6 sm:px-6 lg:px-8">
		<a
			href="/"
			aria-label="Henry's Liquidation Store home"
			class="flex min-h-11 shrink-0 items-center gap-2 sm:gap-3"
		>
			<Logo class="h-9 w-auto shrink-0 sm:h-12" />
			<span
				class="flex flex-col items-center gap-1 leading-none font-black whitespace-nowrap uppercase [font-stretch:125%]"
			>
				<span class="text-lg leading-none sm:text-[1.6rem]">Henry's</span>
				<span
					class="bg-brand-red px-1.5 py-1 text-[0.56rem] leading-none tracking-wide text-white sm:text-[0.72rem]"
					>Liquidation Store</span
				>
			</span>
		</a>

		{#if !isAdminPage}
			<div class="hidden min-w-0 flex-1 sm:block">
				<SearchBar
					bind:value={searchValue}
					id="nav-search-desktop"
					placeholder="Search dryers, bedroom sets, sofas…"
				/>
			</div>

			<div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
				{#if isAdmin}
					<a
						href="/admin"
						data-sveltekit-preload-data="off"
						class="inline-flex min-h-11 items-center rounded-full border border-brand-dark px-3 text-sm font-semibold hover:bg-brand-bg"
						>Admin</a
					>
				{/if}

				<a
					href="tel:{STORE_PHONE_TEL}"
					aria-label="Call {STORE_PHONE_DISPLAY}"
					class="{iconButton} gap-2 xl:px-3"
				>
					<svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
						<path
							fill-rule="evenodd"
							d="M2 3.5A1.5 1.5 0 013.5 2h1.148a1.5 1.5 0 011.465 1.175l.716 3.223a1.5 1.5 0 01-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 006.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 011.767-1.052l3.223.716A1.5 1.5 0 0118 15.352V16.5a1.5 1.5 0 01-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 012.43 8.326 13.019 13.019 0 012 5V3.5z"
							clip-rule="evenodd"
						/>
					</svg>
					<span class="hidden font-semibold whitespace-nowrap xl:inline">{STORE_PHONE_DISPLAY}</span
					>
				</a>

				<a
					href="/cart"
					aria-label="Cart, {itemCount} {itemCount === 1 ? 'item' : 'items'}"
					aria-current={path === '/cart' ? 'page' : undefined}
					class="{iconButton} relative"
				>
					<svg
						class="h-6 w-6"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="2"
						stroke="currentColor"
						aria-hidden="true"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
						/>
					</svg>
					{#if itemCount > 0}
						<span
							class="absolute top-0 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-red px-1 text-xs font-bold text-white"
						>
							{itemCount > 9 ? '9+' : itemCount}
						</span>
					{/if}
				</a>
			</div>
		{:else}
			<a
				href="/"
				class="ml-auto inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] border border-brand-dark px-3 text-sm font-semibold hover:bg-brand-bg"
				>View store</a
			>
		{/if}
	</div>
</nav>

{#if !isAdminPage}
	<!-- Phones: search in reach on every page. It scrolls away with the page, and
	     the shop has its own search inside the filter bar. -->
	{#if !isShopPage}
		<div class="relative z-[90] flex items-center gap-2 bg-brand-red px-4 pt-2 pb-3 sm:hidden">
			<SearchBar
				bind:value={searchValue}
				id="nav-search-mobile"
				placeholder="Search dryers, sofas…"
			/>
			<a
				href="/shop"
				class="flex min-h-11 shrink-0 items-center rounded-[var(--radius-md)] bg-brand-dark px-4 font-bold text-white"
				>Shop all</a
			>
		</div>
	{/if}

	<!-- Larger screens: every department one click away, with today's hours. -->
	<div class="hidden bg-brand-red text-white sm:block">
		<div
			class="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 text-[0.95rem] lg:px-8"
		>
			<ul class="-mx-3 flex min-w-0 overflow-x-auto">
				{#each links as link (link.href)}
					<li>
						<a
							href={link.href}
							aria-current={path === link.href ? 'page' : undefined}
							class="flex min-h-12 items-center border-b-3 px-3 font-semibold whitespace-nowrap hover:border-white {path ===
							link.href
								? 'border-white'
								: 'border-transparent'}">{link.label}</a
						>
					</li>
				{/each}
			</ul>
			<a href="/#visit-us" class="hidden shrink-0 text-sm font-semibold hover:underline lg:block"
				><StoreStatus /></a
			>
		</div>
	</div>
{/if}
