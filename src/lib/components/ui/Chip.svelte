<script>
	/**
	 * @type {{
	 *   label: string;
	 *   active?: boolean;
	 *   removable?: boolean;
	 *   onRemove?: () => void;
	 *   onClick?: () => void;
	 *   href?: string;
	 *   class?: string;
	 *   children?: import('svelte').Snippet;
	 * }}
	 */
	let {
		label,
		active = false,
		removable = false,
		onRemove = undefined,
		onClick = undefined,
		href = undefined,
		class: className = '',
		children
	} = $props();

	let toneClasses = $derived(
		active
			? 'border-brand-action bg-brand-action text-white'
			: 'border-brand-light bg-white text-brand-dark hover:border-brand-brown/60 hover:text-brand-brown'
	);
</script>

{#if href}
	<a
		{href}
		class="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 {toneClasses} {className}"
	>
		{@render children?.()}
		<span>{label}</span>
	</a>
{:else if onClick}
	<button
		type="button"
		onclick={onClick}
		class="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 {toneClasses} {className}"
	>
		{@render children?.()}
		<span>{label}</span>
	</button>
{:else if removable}
	<!-- One button: Clarity showed shoppers tapping the words, not only the X. -->
	<button
		type="button"
		onclick={onRemove}
		aria-label="Remove {label} filter"
		class="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-brand-mid bg-white px-3.5 text-sm font-medium text-brand-dark hover:border-brand-red hover:text-brand-red {className}"
	>
		<span class="truncate">{label}</span>
		<svg
			class="h-4 w-4 shrink-0"
			fill="none"
			viewBox="0 0 24 24"
			stroke="currentColor"
			stroke-width="2.5"
			aria-hidden="true"
		>
			<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
		</svg>
	</button>
{:else}
	<span
		class="inline-flex min-h-11 max-w-full items-center rounded-full border border-brand-mid bg-white px-3.5 text-sm font-medium text-brand-dark {className}"
	>
		<span class="truncate">{label}</span>
	</span>
{/if}
