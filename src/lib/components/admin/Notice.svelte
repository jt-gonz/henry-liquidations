<!-- Result of an action, or something the store owner should know. -->
<script>
	/** @type {{ tone?: 'success' | 'error' | 'info', class?: string, children: import('svelte').Snippet }} */
	let { tone = 'info', class: className = '', children } = $props();

	const tones = {
		success: 'border-green-700 bg-green-50 text-green-900',
		error: 'border-red-700 bg-red-50 text-red-900',
		info: 'border-brand-mid bg-brand-bg text-brand-dark'
	};
</script>

<div
	role={tone === 'error' ? 'alert' : 'status'}
	class="mb-4 rounded-[var(--radius-md)] border px-4 py-3 text-[0.95rem] {tones[tone]} {className}"
>
	{@render children()}
</div>
