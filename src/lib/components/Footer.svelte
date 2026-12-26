<script>
	import Logo from '$lib/components/Logo.svelte';
	import HolidayHours from '$lib/components/seasonal/HolidayHours.svelte';
	import { page } from '$app/stores';
	import { BUILT_IN_SHELVES } from '$lib/constants/shop.js';
	import { STORE_HOURS } from '$lib/constants/hours.js';
	import {
		STORE_ADDRESS,
		STORE_EMAIL,
		STORE_PHONE_DISPLAY,
		STORE_PHONE_TEL
	} from '$lib/constants/delivery.js';

	const linkClass =
		'inline-flex min-h-11 items-center text-brand-light underline-offset-4 hover:text-white hover:underline';

	let shopLinks = $derived([
		{ href: '/shop', label: 'Shop all' },
		...BUILT_IN_SHELVES.map((s) => ({ href: `/shop/${s.slug}`, label: s.label })),
		.../** @type {{ slug: string, label: string }[]} */ ($page.data?.navCategories ?? []).map(
			(c) => ({ href: `/shop/${c.slug}`, label: c.label })
		)
	]);
	const helpLinks = [
		{ href: '/delivery', label: 'Delivery & setup prices' },
		{ href: '/shipping-policy', label: 'Shipping policy' },
		{ href: '/privacy-policy', label: 'Privacy policy' },
		{ href: '/cart', label: 'My cart' }
	];
	const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(STORE_ADDRESS)}`;
</script>

<footer class="mt-auto bg-brand-dark text-brand-light">
	<div class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
		<div class="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[2fr_1fr_1fr_1.5fr]">
			<div class="col-span-2 lg:col-span-1">
				<Logo class="h-14 w-auto text-white" />
				<p class="mt-4 text-2xl font-extrabold text-white [font-stretch:112%]">
					Henry's Liquidation Store
				</p>
				<ul class="mt-3">
					<li>
						<a href={mapUrl} target="_blank" rel="noopener noreferrer" class={linkClass}
							>{STORE_ADDRESS}</a
						>
					</li>
					<li><a href="tel:{STORE_PHONE_TEL}" class={linkClass}>{STORE_PHONE_DISPLAY}</a></li>
					<li><a href="mailto:{STORE_EMAIL}" class="{linkClass} break-all">{STORE_EMAIL}</a></li>
				</ul>
			</div>
			{#each [{ title: 'Shop', links: shopLinks }, { title: 'Help', links: helpLinks }] as group (group.title)}
				<div>
					<h2 class="text-lg font-bold text-white">{group.title}</h2>
					<ul class="mt-2">
						{#each group.links as link (link.href)}
							<li><a href={link.href} class={linkClass}>{link.label}</a></li>
						{/each}
					</ul>
				</div>
			{/each}
			<div class="col-span-2 lg:col-span-1">
				<h2 class="text-lg font-bold text-white">Hours</h2>
				<dl class="mt-3 space-y-2">
					{#each STORE_HOURS as h (h.label)}
						<div class="flex max-w-sm justify-between gap-4">
							<dt>{h.label}</dt>
							<dd class="font-semibold whitespace-nowrap text-white">{h.display}</dd>
						</div>
					{/each}
				</dl>
				<HolidayHours tone="dark" />
			</div>
		</div>
		<p class="mt-12 border-t border-white/15 pt-6 text-sm">
			&copy; {new Date().getFullYear()} Henry's Liquidation Store. All rights reserved.
		</p>
	</div>
</footer>
