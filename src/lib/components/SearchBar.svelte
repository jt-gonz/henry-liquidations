<script>
	import { goto } from '$app/navigation';
	import { debounce } from '$lib/utils/debounce.js';
	import { imageUrl } from '$lib/utils/image.js';
	import Button from '$lib/components/ui/Button.svelte';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';
	import { WASHER_DRYER_SLUG } from '$lib/constants/shop.js';
	import { inStoreAppliance } from '$lib/constants/inStoreAppliances.js';

	/**
	 * @type {{
	 *   value?: string;
	 *   placeholder?: string;
	 *   autofocus?: boolean;
	 *   id?: string;
	 *   onClose?: () => void;
	 * }}
	 */
	let {
		value = $bindable(''),
		placeholder = 'Search furniture, appliances…',
		autofocus = false,
		id = 'global-search',
		onClose = undefined
	} = $props();

	/** @type {{ id: string, name: string, slug: string, price: number, image_url?: string[], category?: string }[]} */
	let results = $state([]);
	/** The query `results` answers; `value` runs ahead of it while typing. */
	let resultsQuery = $state('');
	let appliance = $derived(inStoreAppliance(resultsQuery, results));
	let status = $state(/** @type {'idle' | 'loading' | 'empty' | 'results' | 'error'} */ ('idle'));
	/** @type {{ label: string, slug: string | null }[]} */
	let categories = $state([]);
	let open = $state(false);
	let activeIndex = $state(-1);
	/** @type {HTMLInputElement | undefined} */
	let inputEl = $state();
	/** @type {HTMLDivElement | undefined} */
	let rootEl = $state();

	/** In-flight suggestion request, cancelled when a newer one starts. */
	/** @type {AbortController | null} */
	let pending = null;

	const runSearch = debounce(async (/** @type {string} */ query) => {
		// Cancel the previous request so a slow, older response can't
		// overwrite results for what the shopper has typed since.
		pending?.abort();
		pending = null;

		if (!query.trim()) {
			results = [];
			status = 'idle';
			return;
		}

		const controller = new AbortController();
		pending = controller;
		status = 'loading';
		try {
			const res = await fetch(
				`/api/products?suggest=1&search=${encodeURIComponent(query)}&limit=5`,
				{ signal: controller.signal }
			);
			if (!res.ok) throw new Error(`Search failed: ${res.status}`);
			const json = await res.json();
			if (controller.signal.aborted) return;
			results = json.products ?? [];
			resultsQuery = query;
			categories = json.categories ?? [];
			status = results.length > 0 ? 'results' : 'empty';
		} catch (e) {
			if (controller.signal.aborted) return;
			console.error('Search suggestion fetch failed:', e);
			results = [];
			status = 'error';
		}
	}, 250);

	function handleInput() {
		activeIndex = -1;
		open = true;
		runSearch(value);
	}

	function seeAllHref() {
		return `/shop?search=${encodeURIComponent(value.trim())}`;
	}

	function goToActiveOrAll() {
		if (activeIndex >= 0 && results[activeIndex]) {
			goto(`/product/${results[activeIndex].slug}`);
		} else if (value.trim()) {
			goto(seeAllHref());
		} else {
			return;
		}
		close();
	}

	/** Hide the suggestions only; the search box (and any overlay around it) stays open. */
	function closeDropdown() {
		open = false;
		activeIndex = -1;
	}

	/** Hide the suggestions and tell the parent the search is done (after navigating or Escape). */
	function close() {
		closeDropdown();
		onClose?.();
	}

	/** @param {KeyboardEvent} e */
	function handleKeydown(e) {
		if (e.key === 'Escape') {
			close();
			inputEl?.blur();
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (results.length > 0) activeIndex = Math.min(activeIndex + 1, results.length - 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (results.length > 0) activeIndex = Math.max(activeIndex - 1, -1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			goToActiveOrAll();
		}
	}

	$effect(() => {
		if (autofocus) inputEl?.focus();
	});
</script>

<div class="relative w-full" bind:this={rootEl}>
	<!-- z-50 keeps the input above the outside-click backdrop (z-40), so
	     tapping back into the box to edit doesn't count as an outside click. -->
	<div class="relative z-50">
		<svg
			class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-brand-mid-text"
			viewBox="0 0 20 20"
			fill="currentColor"
			aria-hidden="true"
		>
			<path
				fill-rule="evenodd"
				d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
				clip-rule="evenodd"
			/>
		</svg>
		<input
			{id}
			bind:this={inputEl}
			type="search"
			aria-label="Search products"
			{placeholder}
			bind:value
			oninput={handleInput}
			onfocus={() => (open = true)}
			onkeydown={handleKeydown}
			autocomplete="off"
			class="block w-full rounded-[var(--radius-md)] border border-brand-light bg-white py-2.5 pr-3 pl-9 text-sm text-brand-dark placeholder-brand-mid/60 focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none"
		/>
	</div>

	{#if open && value.trim()}
		<!-- Backdrop closes the dropdown on outside click -->
		<button
			type="button"
			class="fixed inset-0 z-40 cursor-default"
			aria-label="Close search suggestions"
			tabindex="-1"
			onclick={closeDropdown}
		></button>
		<div
			class="absolute top-full right-0 left-0 z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-[var(--radius-xl)] border border-brand-light bg-white py-2 shadow-popover"
		>
			{#if status === 'loading'}
				<p class="px-4 py-3 text-sm text-brand-mid-text">Searching…</p>
			{:else if status === 'empty'}
				<div class="space-y-3 px-4 py-3 text-sm">
					{#if appliance}
						<p class="font-semibold text-brand-dark">We sell {appliance} at the store.</p>
						<p class="text-brand-mid-text">Call for what's in stock.</p>
					{:else}
						<p class="break-words text-brand-dark">Nothing online matches "{value.trim()}".</p>
						<p class="text-brand-mid-text">Call the store to ask what is in the showroom.</p>
					{/if}
					<Button href="tel:{STORE_PHONE_TEL}" class="min-h-11 w-full">
						Call {STORE_PHONE_DISPLAY}
					</Button>
					<ul class="flex flex-wrap gap-2">
						{#each [{ label: 'Washers & Dryers', slug: WASHER_DRYER_SLUG }, ...categories.filter((c) => c.slug)] as cat (cat.slug)}
							<li>
								<Button
									variant="outline"
									pill
									href="/shop/{cat.slug}"
									onclick={close}
									class="min-h-11"
								>
									{cat.label}
								</Button>
							</li>
						{/each}
					</ul>
				</div>
			{:else if status === 'error'}
				<p class="px-4 py-3 text-sm text-brand-mid-text">Search suggestions aren't loading.</p>
			{:else if status === 'results'}
				{#if appliance}
					<div class="space-y-2 border-b border-brand-light px-4 pt-1 pb-3 text-sm">
						<p class="font-semibold text-brand-dark">We sell {appliance} at the store.</p>
						<p class="text-brand-mid-text">Call for what's in stock.</p>
						<Button href="tel:{STORE_PHONE_TEL}" class="min-h-11 w-full">
							Call {STORE_PHONE_DISPLAY}
						</Button>
					</div>
				{/if}
				{#each results as result, i (result.id)}
					<a
						href="/product/{result.slug}"
						onclick={close}
						class="flex items-center gap-3 px-4 py-2 text-sm transition-colors {activeIndex === i
							? 'bg-brand-bg'
							: 'hover:bg-brand-bg'}"
					>
						<span
							class="h-10 w-10 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-brand-light/30"
						>
							{#if result.image_url?.[0]}
								<img
									src={imageUrl(result.image_url[0], 96)}
									alt=""
									class="h-full w-full object-cover"
									loading="lazy"
								/>
							{/if}
						</span>
						<span class="min-w-0 flex-1 truncate font-medium text-brand-dark">{result.name}</span>
						<span class="shrink-0 font-medium text-brand-brown-text"
							>${Number(result.price).toFixed(2)}</span
						>
					</a>
				{/each}
			{/if}

			{#if value.trim()}
				<a
					href={seeAllHref()}
					onclick={close}
					class="mt-1 block border-t border-brand-light px-4 py-2.5 text-sm font-semibold text-brand-brown-text hover:text-brand-dark"
				>
					See all results for "{value}"
				</a>
			{/if}
		</div>
	{/if}
</div>
