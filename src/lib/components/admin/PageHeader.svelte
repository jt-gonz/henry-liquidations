<!-- Title row of an admin page: optional back link, title, note and actions. -->
<script>
	/**
	 * @type {{
	 *   title: string,
	 *   note?: string,
	 *   back?: { href: string, label: string },
	 *   actions?: import('svelte').Snippet
	 * }}
	 */
	let { title, note = '', back, actions } = $props();
</script>

<header class="mb-5 sm:mb-6">
	{#if back}
		<a
			href={back.href}
			class="-mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-mid-text hover:text-brand-dark"
			><span aria-hidden="true">←</span> {back.label}</a
		>
	{/if}
	<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
		<h1 class="text-3xl font-extrabold text-brand-dark">{title}</h1>
		{#if actions}
			<div class="flex flex-wrap items-center gap-2">{@render actions()}</div>
		{/if}
	</div>
	{#if note}
		<p class="mt-1.5 max-w-2xl text-brand-mid-text">{note}</p>
	{/if}
</header>
