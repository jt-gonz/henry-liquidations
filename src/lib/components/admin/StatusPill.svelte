<!-- Short status with a colored dot, so it never depends on color alone. -->
<script>
	/** @type {{ tone?: 'good' | 'warn' | 'bad' | 'neutral', class?: string, children: import('svelte').Snippet }} */
	let { tone = 'neutral', class: className = '', children } = $props();

	const dots = {
		good: 'bg-green-600',
		warn: 'bg-amber-500',
		bad: 'bg-red-600',
		neutral: 'bg-brand-mid'
	};
</script>

<span
	class="inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap text-brand-dark {className}"
>
	<span class="h-2 w-2 shrink-0 rounded-full {dots[tone]}" aria-hidden="true"></span>
	{@render children()}
</span>
