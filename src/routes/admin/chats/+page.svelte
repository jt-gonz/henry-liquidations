<!-- Admin Chats: every customer chat, the ones that need a person first. -->
<script>
	import { invalidate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import { outlineButton, panel } from '$lib/components/admin/styles.js';
	import { chatStatus, chatTime } from '$lib/utils/chatStatus.js';

	let { data } = $props();

	const filters = [
		{ value: 'all', text: 'All' },
		{ value: 'waiting', text: 'Needs a person' }
	];

	/** @param {string} view @param {number} [pageNumber] */
	function href(view, pageNumber = 1) {
		const query = [view === 'all' ? '' : `view=${view}`, pageNumber > 1 ? `page=${pageNumber}` : '']
			.filter(Boolean)
			.join('&');
		return `${resolve('/admin/chats')}${query ? `?${query}` : ''}`;
	}

	// New chats show up without reloading.
	$effect(() => {
		const timer = setInterval(() => {
			if (document.visibilityState === 'visible') invalidate('chat:list');
		}, 20_000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head>
	<title>Chats | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader title="Chats">
		{#snippet actions()}
			<a href={resolve('/admin/chats/insights')} class={outlineButton}>What customers ask</a>
		{/snippet}
	</PageHeader>

	{#if !data.enabled}
		<Notice>
			The chat button is off. It turns on when ANTHROPIC_API_KEY is set in the hosting settings and
			the site is redeployed.
		</Notice>
	{/if}

	<nav aria-label="Filter chats" class="grid max-w-sm grid-cols-2 gap-1.5">
		{#each filters as filter (filter.value)}
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={href(filter.value)}
				data-sveltekit-replacestate
				aria-current={data.view === filter.value ? 'page' : undefined}
				class="flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border px-2 text-[0.95rem] font-semibold whitespace-nowrap {data.view ===
				filter.value
					? 'border-brand-dark bg-brand-dark text-white'
					: 'border-brand-mid bg-white text-brand-dark hover:border-brand-dark'}">{filter.text}</a
			>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/each}
	</nav>

	{#if data.loadFailed}
		<Notice tone="error" class="mt-4">The chats didn't load. Reload the page to try again.</Notice>
	{:else if data.chats.length === 0}
		<div class="{panel} mt-4 text-center">
			<p>{data.view === 'waiting' ? 'Nobody is waiting for a person.' : 'No chats yet.'}</p>
		</div>
	{:else}
		<p class="mt-4 mb-2 text-sm text-brand-mid-text">
			{data.total}
			{data.total === 1 ? 'chat' : 'chats'}
		</p>
		<ul
			class="divide-y divide-brand-light overflow-hidden rounded-[var(--radius-xl)] border border-brand-light bg-white"
		>
			{#each data.chats as chat (chat.id)}
				{@const state = chatStatus(chat.status)}
				<li>
					<a
						href={resolve('/admin/chats/[id]', { id: chat.id })}
						class="block border-l-4 py-3 pr-4 pl-3 hover:bg-brand-bg {chat.status === 'waiting'
							? 'border-l-amber-500'
							: 'border-l-transparent'}"
					>
						<span class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
							<span class="font-semibold">
								{chat.contact_name || chat.contact_info || chat.topic || 'Customer'}
							</span>
							<StatusPill tone={state.tone}>{state.text}</StatusPill>
						</span>
						<span class="mt-1 line-clamp-2 block break-words">
							{chat.summary || chat.preview || 'No message yet'}
						</span>
						<span class="mt-1 block text-sm text-brand-mid-text">
							{chatTime(chat.last_message_at)}{chat.solved === false ? ', not solved' : ''}
						</span>
					</a>
				</li>
			{/each}
		</ul>

		{#if data.totalPages > 1}
			<nav aria-label="Pages" class="mt-4 flex items-center justify-between gap-3">
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				{#if data.page > 1}
					<a href={href(data.view, data.page - 1)} class="{outlineButton} w-24">Newer</a>
				{:else}
					<span class="w-24"></span>
				{/if}
				<span class="text-sm text-brand-mid-text">Page {data.page} of {data.totalPages}</span>
				{#if data.page < data.totalPages}
					<a href={href(data.view, data.page + 1)} class="{outlineButton} w-24">Older</a>
				{:else}
					<span class="w-24"></span>
				{/if}
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</nav>
		{/if}
	{/if}
</div>
