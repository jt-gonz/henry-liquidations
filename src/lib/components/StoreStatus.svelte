<!-- "Open today until 7 PM", worked out in the store's own time zone. -->
<script>
	import { openStatus } from '$lib/constants/hours.js';

	/** @type {{ class?: string }} */
	let { class: className = '' } = $props();

	const status = openStatus();
</script>

{#if status}
	<span class="inline-flex items-center gap-2 {className}">
		<span
			class="h-2 w-2 shrink-0 rounded-full {status.open
				? 'bg-green-600'
				: 'bg-brand-mid'} ring-2 ring-white"
			aria-hidden="true"
		></span>
		{status.text}
	</span>
{/if}
