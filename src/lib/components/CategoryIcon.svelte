<script>
	/**
	 * Line-art glyph for one storefront category, drawn in the same
	 * monochrome style as the brand board's furniture/appliance marks.
	 *
	 * Keyed by `categories.value`, so every value in the supplier taxonomy
	 * (supabase/migrations/021) has a glyph whether or not that category is
	 * active yet — activating one in Admin must never leave a blank tile.
	 * The lowercase keys (`washers-dryers`, `refrigerators`, `stoves`) are saved
	 * filters over Appliances, not rows in `categories`.
	 *
	 * @type {{ category: string; class?: string }}
	 */
	let { category, class: className = 'h-6 w-6' } = $props();
</script>

<svg
	class={className}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.6"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if category === 'BEDROOMS'}
		<!-- bed: headboard, pillow, mattress -->
		<path d="M2 18v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5" />
		<path d="M2 15h20" />
		<path d="M6 11V9a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2" />
		<path d="M2 18v2M22 18v2" />
	{:else if category === 'LIVING_ROOMS'}
		<!-- sofa -->
		<path d="M5 11V9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2" />
		<path d="M3 11h18v6H3z" />
		<path d="M6 17v2M18 17v2" />
	{:else if category === 'APPLIANCES' || category === 'refrigerators'}
		<!-- refrigerator -->
		<rect x="5" y="2" width="14" height="20" rx="2" />
		<path d="M5 10h14" />
		<path d="M8 6v2M8 13v3" />
	{:else if category === 'DINING_ROOMS'}
		<!-- dining set from above: table with four chairs -->
		<rect x="7" y="7" width="10" height="10" rx="2" />
		<path d="M9.5 4h5M9.5 20h5" />
		<path d="M4 9.5v5M20 9.5v5" />
	{:else if category === 'OCCASIONAL'}
		<!-- occasional / coffee table -->
		<path d="M3 9h18" />
		<path d="M6 9v10M18 9v10" />
		<path d="M6 14h12" />
	{:else if category === 'ACCENT_CHAIR'}
		<!-- armchair -->
		<path d="M7 12V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v5" />
		<path d="M5 12h14v5H5z" />
		<path d="M7 17v3M17 17v3" />
	{:else if category === 'ACCENTS_TV_STANDS'}
		<!-- television on a console -->
		<rect x="5" y="3" width="14" height="10" rx="1" />
		<path d="M12 13v2" />
		<path d="M3 15h18v5H3z" />
	{:else if category === 'BUNK_BEDS'}
		<!-- two stacked mattresses between corner posts -->
		<path d="M4 3v18M20 3v18" />
		<path d="M4 7h16v2.5H4z" />
		<path d="M4 15h16v2.5H4z" />
	{:else if category === 'DAY_BEDS'}
		<!-- daybed: full back rail, one low arm, bolster pillow -->
		<path d="M3 13V6h18v3" />
		<path d="M3 13h18v5H3z" />
		<path d="M6 13v-2h4v2" />
		<path d="M5 18v2M19 18v2" />
	{:else if category === 'GLAMOUR'}
		<!-- sparkle -->
		<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
		<path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
	{:else if category === 'STOOLS'}
		<!-- stool -->
		<path d="M5 8h14" />
		<path d="M7 8l-2 11M17 8l2 11" />
		<path d="M6.5 14h11" />
	{:else if category === 'ACCESSORIES'}
		<!-- table lamp -->
		<path d="M8 3h8l2 6H6z" />
		<path d="M12 9v8" />
		<path d="M8 20h8" />
	{:else if category === 'SUPPLIES'}
		<!-- shipping carton -->
		<path d="M3 7l9-4 9 4v10l-9 4-9-4z" />
		<path d="M3 7l9 4 9-4" />
		<path d="M12 11v10" />
	{:else if category === 'ALL'}
		<!-- the "no category" filter: everything -->
		<rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
		<rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
		<rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
		<rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
	{:else if category === 'stoves'}
		<!-- stove: control panel, oven door with handle and window -->
		<rect x="4" y="3" width="16" height="18" rx="2" />
		<path d="M4 8h16" />
		<path d="M7.5 5.5h.01M12 5.5h.01M16.5 5.5h.01" />
		<path d="M8 11h8" />
		<rect x="7.5" y="13.5" width="9" height="4.5" rx="1" />
	{:else if category === 'washers-dryers'}
		<!-- washing machine -->
		<rect x="4" y="2" width="16" height="20" rx="2" />
		<circle cx="12" cy="14" r="4.5" />
		<path d="M7 6h2M11 6h2" />
	{:else}
		<!-- fallback: a tag, for any category added without its own glyph -->
		<path d="M3 11V5a2 2 0 0 1 2-2h6l10 10-8 8z" />
		<circle cx="7.5" cy="7.5" r="1.1" />
	{/if}
</svg>
