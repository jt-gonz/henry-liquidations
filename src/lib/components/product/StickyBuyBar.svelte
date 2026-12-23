<!-- Phone-only bottom bar, shown while the main Add to Cart button is off screen. -->
<script>
	import { formatPrice } from '$lib/utils/price.js';

	/**
	 * @type {{
	 *   target: HTMLElement | undefined;
	 *   name: string;
	 *   price: number;
	 *   added: boolean;
	 *   hidden?: boolean;
	 *   onadd: () => void;
	 * }}
	 */
	let { target, name, price, added, hidden = false, onadd } = $props();

	let targetOffScreen = $state(false);
	let footerEndVisible = $state(false);

	$effect(() => {
		if (!target) return;
		const observer = new IntersectionObserver(
			([entry]) => (targetOffScreen = !entry.isIntersecting),
			// The sticky navbar covers the top of the viewport.
			{ rootMargin: '-60px 0px 0px 0px' }
		);
		observer.observe(target);
		return () => observer.disconnect();
	});

	// Step aside at the very bottom so the footer's last line is never covered.
	$effect(() => {
		const footerEnd = document.querySelector('footer > div > :last-child');
		if (!footerEnd) return;
		const observer = new IntersectionObserver(
			([entry]) => (footerEndVisible = entry.isIntersecting)
		);
		observer.observe(footerEnd);
		return () => observer.disconnect();
	});

	const action =
		'flex min-h-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-brand-action px-6 text-base font-bold text-white hover:bg-brand-action-hover focus-visible:ring-2 focus-visible:ring-brand-action focus-visible:ring-offset-2 focus-visible:outline-none';
</script>

{#if targetOffScreen && !footerEndVisible && !hidden}
	<div
		data-testid="sticky-buy-bar"
		class="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-brand-light bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
	>
		<div class="min-w-0">
			<p class="truncate text-sm text-brand-mid-text">{name}</p>
			<p class="text-lg font-bold text-brand-dark">{formatPrice(price)}</p>
		</div>
		{#if added}
			<a href="/cart" class={action}>View cart</a>
		{:else}
			<button type="button" class={action} onclick={onadd}>Add to cart</button>
		{/if}
	</div>
{/if}
