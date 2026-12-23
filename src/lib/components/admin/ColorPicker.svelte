<script>
	import { getColorName } from '$lib/constants/colors.js';
	import { outlineButton } from './styles.js';

	/** @type {{ colors: string[], name?: string }} */
	let { colors = $bindable([]), name = 'colors' } = $props();

	// A curated set of common furniture/appliance colors for one-click adding.
	const PRESETS = [
		'#000000',
		'#FFFFFF',
		'#808080',
		'#C0C0C0',
		'#F5F5DC',
		'#D2B48C',
		'#8B4513',
		'#D2691E',
		'#000080',
		'#006400',
		'#800000',
		'#FF0000'
	];

	let customColor = $state('#000000');

	/** @param {string} hex */
	function normalize(hex) {
		return hex.toUpperCase();
	}

	/** @param {string} hex */
	function isSelected(hex) {
		return colors.some((c) => normalize(c) === normalize(hex));
	}

	/** @param {string} hex */
	function addColor(hex) {
		if (!isSelected(hex)) {
			colors = [...colors, hex];
		}
	}

	/** @param {string} hex */
	function removeColor(hex) {
		colors = colors.filter((c) => normalize(c) !== normalize(hex));
	}

	// Custom picks sit in the same grid as the common colors, so one tap removes either.
	let swatches = $derived(
		[...PRESETS, ...colors.filter((c) => !PRESETS.includes(normalize(c)))].map((hex) => ({
			hex,
			selected: isSelected(hex)
		}))
	);

	/** Whether a hex color is light enough to need a dark checkmark instead of white. @param {string} hex */
	function isLight(hex) {
		const c = hex.replace('#', '');
		const r = parseInt(c.substring(0, 2), 16);
		const g = parseInt(c.substring(2, 4), 16);
		const b = parseInt(c.substring(4, 6), 16);
		return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.65;
	}
</script>

<div>
	<div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
		{#each swatches as { hex, selected } (hex)}
			<button
				type="button"
				onclick={() => (selected ? removeColor(hex) : addColor(hex))}
				aria-pressed={selected}
				class="flex min-h-22 min-w-0 flex-col items-center gap-1.5 rounded-[var(--radius-md)] border px-1 py-2 text-brand-dark {selected
					? 'border-brand-dark font-semibold ring-1 ring-brand-dark'
					: 'border-brand-light hover:border-brand-mid'}"
			>
				<span
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand-mid"
					style="background-color: {hex}"
				>
					{#if selected}
						<svg
							class="h-5 w-5"
							viewBox="0 0 24 24"
							fill="none"
							stroke={isLight(hex) ? '#000' : '#fff'}
							stroke-width="3"
							aria-hidden="true"
						>
							<path d="M5 12.5l4.5 4.5L19 7.5" />
						</svg>
					{/if}
				</span>
				<span class="max-w-full text-center text-xs leading-tight break-words">
					{getColorName(hex)}
				</span>
			</button>
		{/each}
	</div>

	<div class="mt-3 flex items-center gap-2">
		<input
			type="color"
			bind:value={customColor}
			aria-label="Pick another color"
			class="h-11 w-14 shrink-0 cursor-pointer rounded-[var(--radius-md)] border border-brand-mid bg-white p-1"
		/>
		<button type="button" onclick={() => addColor(customColor)} class={outlineButton}>
			Add this color
		</button>
	</div>

	<p class="mt-2 text-sm text-brand-mid-text" aria-live="polite">
		{colors.length > 0
			? `Selected: ${colors.map(getColorName).join(', ')}`
			: 'No colors selected. The product shows without color options.'}
	</p>

	<input type="hidden" {name} value={JSON.stringify(colors)} />
</div>
