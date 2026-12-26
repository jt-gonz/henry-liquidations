<!-- What customers ask in chat, and what the site is missing. -->
<script>
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import { panel } from '$lib/components/admin/styles.js';
	import { chatTime } from '$lib/utils/chatStatus.js';

	let { data } = $props();
	let stats = $derived(data.stats);

	/** @param {number} part @param {number} whole */
	const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '0%');

	/** @param {number | null} seconds */
	function wait(seconds) {
		if (seconds === null) return 'No waits yet';
		if (seconds < 60) return 'Under 1 min';
		if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
		return `${(seconds / 3600).toFixed(1)} hours`;
	}

	let tiles = $derived(
		stats
			? [
					{
						name: 'Chats',
						value: String(stats.chats),
						note: 'Conversations customers started.'
					},
					{
						name: 'Solved',
						value: percent(stats.solved, stats.labeled),
						note: 'The customer got what they asked for.'
					},
					{
						name: 'Wanted a person',
						value: percent(stats.askedForPerson, stats.chats),
						note: `You joined ${stats.personJoined} ${stats.personJoined === 1 ? 'chat' : 'chats'}.`
					},
					{
						name: 'Typical wait',
						value: wait(stats.medianWaitSeconds),
						note: 'From asking for a person to you joining.'
					},
					{
						name: 'Went to the cart',
						value: percent(stats.reachedCart, stats.chats),
						note: 'Opened the cart or checkout after chatting.'
					}
				]
			: []
	);
	let topicMax = $derived(Math.max(1, ...(stats?.topics ?? []).map((t) => t.count)));
</script>

<svelte:head>
	<title>What customers ask | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title="What customers ask"
		note="Chats are sorted automatically about 30 minutes after they go quiet."
		back={{ href: resolve('/admin/chats'), label: 'Chats' }}
	/>

	<nav aria-label="Period" class="mb-4 grid max-w-sm grid-cols-3 gap-1.5">
		{#each data.periods as days (days)}
			<a
				href="{resolve('/admin/chats/insights')}?days={days}"
				data-sveltekit-replacestate
				aria-current={data.days === days ? 'page' : undefined}
				class="flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border px-2 text-[0.95rem] font-semibold whitespace-nowrap {data.days ===
				days
					? 'border-brand-dark bg-brand-dark text-white'
					: 'border-brand-mid bg-white text-brand-dark hover:border-brand-dark'}">{days} days</a
			>
		{/each}
	</nav>

	{#if !stats}
		<Notice tone="error">The numbers didn't load. Reload the page to try again.</Notice>
	{:else}
		<dl class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
			{#each tiles as tile (tile.name)}
				<div class={panel}>
					<dt class="text-sm font-semibold">{tile.name}</dt>
					<dd class="mt-1 text-2xl font-bold tabular-nums">{tile.value}</dd>
					<dd class="mt-2 text-sm text-brand-mid-text">{tile.note}</dd>
				</div>
			{/each}
		</dl>

		<div class="mt-3 grid grid-cols-1 items-start gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-2">
			<section class={panel}>
				<h2 class="font-bold">What chats are about</h2>
				{#if stats.topics.length === 0}
					<p class="mt-2 text-brand-mid-text">No sorted chats in this period.</p>
				{:else}
					<ul class="mt-3 space-y-3">
						{#each stats.topics as row (row.topic)}
							<li>
								<div class="flex justify-between gap-3 text-[0.95rem]">
									<span>{row.topic}</span>
									<span class="font-semibold tabular-nums">{row.count}</span>
								</div>
								<div class="mt-1 h-2 rounded-full bg-brand-bg" aria-hidden="true">
									<div
										class="h-2 rounded-full bg-brand-dark"
										style="width: {(row.count / topicMax) * 100}%"
									></div>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class={panel}>
				<h2 class="font-bold">Products people wanted and didn't find</h2>
				{#if stats.missingProducts.length === 0}
					<p class="mt-2 text-brand-mid-text">None in this period.</p>
				{:else}
					<ul class="mt-2 divide-y divide-brand-light">
						{#each stats.missingProducts as row (row.name)}
							<li class="flex justify-between gap-3 py-2.5 text-[0.95rem]">
								<span class="break-words first-letter:uppercase">{row.name}</span>
								<span class="font-semibold tabular-nums">{row.count}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="{panel} lg:col-span-2">
				<h2 class="font-bold">Questions the assistant couldn't answer</h2>
				<p class="mt-1 text-sm text-brand-mid-text">
					Answers to these are worth adding to the website.
				</p>
				{#if stats.unanswered.length === 0}
					<p class="mt-2 text-brand-mid-text">None in this period.</p>
				{:else}
					<ul class="mt-2 divide-y divide-brand-light">
						{#each stats.unanswered as row (row.id)}
							<li>
								<a
									href={resolve('/admin/chats/[id]', { id: row.id })}
									class="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2.5 hover:text-brand-red"
								>
									<span class="underline underline-offset-2">{row.question}</span>
									<span class="text-sm text-brand-mid-text">{chatTime(row.created_at)}</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	{/if}
</div>
