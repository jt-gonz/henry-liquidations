<!-- The store's price sticker: dark figures on sticker lime, cents raised. -->
<script>
	import { formatPrice, priceParts } from '$lib/utils/price.js';

	/** @type {{ price: number | string, from?: boolean, fromLabel?: string, size?: 'sm' | 'md' | 'lg', class?: string }} */
	let { price, from = false, fromLabel = 'From', size = 'md', class: className = '' } = $props();

	let parts = $derived(priceParts(price));

	const sizes = {
		sm: { box: 'px-2 py-0.5', dollars: 'text-lg', cents: 'text-[0.65rem]', from: 'text-xs' },
		md: { box: 'px-2.5 py-1', dollars: 'text-2xl', cents: 'text-xs', from: 'text-sm' },
		lg: { box: 'px-3.5 py-1.5', dollars: 'text-4xl', cents: 'text-base', from: 'text-base' }
	};
	let s = $derived(sizes[size]);
</script>

<span
	class="inline-flex w-fit items-start rounded-[3px] bg-brand-tag leading-none text-brand-dark {s.box} {className}"
>
	<span class="sr-only">{from ? `${fromLabel} ` : ''}{formatPrice(price)}</span>
	<span aria-hidden="true" class="flex items-start">
		{#if from}<span class="mr-1 self-end pb-[0.15em] font-semibold {s.from}">{fromLabel}</span>{/if}
		<span class="font-extrabold tracking-tight tabular-nums {s.dollars}">{parts.dollars}</span>
		<span class="mt-[0.2em] ml-px font-bold tabular-nums {s.cents}">{parts.cents}</span>
	</span>
</span>
