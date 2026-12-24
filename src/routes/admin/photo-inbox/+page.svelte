<!-- Admin: products sent in from the private photo link, waiting to be processed -->
<script>
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import {
		panel,
		label,
		field,
		hint,
		primaryButton,
		outlineButton
	} from '$lib/components/admin/styles.js';
	import { formatPrice } from '$lib/utils/price.js';

	let { data, form } = $props();
	let copied = $state(false);

	const views = [
		{ id: 'new', label: 'To process', empty: 'Nothing waiting. New products will show here.' },
		{ id: 'done', label: 'Done', empty: 'Nothing marked done yet.' },
		{ id: 'removed', label: 'Removed', empty: 'Nothing removed.' }
	];
	let current = $derived(views.find((v) => v.id === data.view) ?? views[0]);

	/** @param {string} iso */
	const when = (iso) =>
		new Date(iso).toLocaleString('en-US', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'America/Indiana/Indianapolis'
		});
</script>

<svelte:head>
	<title>Photo inbox | Admin | Henry's Liquidation Store</title>
</svelte:head>

{#snippet move(/** @type {any} */ drop, /** @type {string} */ status, /** @type {string} */ text)}
	<form method="POST" action="?/setStatus&view={data.view}" use:enhance>
		<input type="hidden" name="id" value={drop.id} />
		<input type="hidden" name="status" value={status} />
		<button
			type="submit"
			class={status === 'done' ? primaryButton : outlineButton}
			aria-label="{text}: {drop.item_code}">{text}</button
		>
	</form>
{/snippet}

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title="Photo inbox"
		note="Products sent in from the photo link. None of this shows in the store."
	/>

	{#if form?.error}
		<Notice tone="error">{form.error}</Notice>
	{/if}

	{#if data.loadError}
		<Notice tone="error">Could not load the photo inbox. Refresh the page to try again.</Notice>
	{:else}
		<section class={panel}>
			{#if data.link}
				<label for="photo-link" class={label}>Photo link</label>
				<div class="mt-1.5 flex flex-wrap gap-2">
					<input
						id="photo-link"
						readonly
						value={data.link}
						onfocus={(e) => e.currentTarget.select()}
						class="{field} min-w-0 flex-1 basis-60"
					/>
					<button
						type="button"
						class={primaryButton}
						onclick={async () => {
							await navigator.clipboard.writeText(data.link ?? '');
							copied = true;
							setTimeout(() => (copied = false), 2000);
						}}>{copied ? 'Copied' : 'Copy link'}</button
					>
				</div>
				<p class={hint}>Anyone with this link can add products here without signing in.</p>
			{:else}
				<p>Make a link to send to whoever takes the photos. They won't need to sign in.</p>
			{/if}
			<form
				method="POST"
				action="?/newLink&view={data.view}"
				class="mt-3"
				use:enhance={({ cancel }) => {
					if (data.link && !confirm('Make a new link? The current one will stop working.')) {
						cancel();
					}
				}}
			>
				<button type="submit" class={data.link ? outlineButton : primaryButton}>
					{data.link ? 'Replace link' : 'Make a link'}
				</button>
			</form>
		</section>

		<nav aria-label="Photo inbox" class="mt-6 mb-3 flex flex-wrap gap-2">
			{#each views as view (view.id)}
				<a
					href="{resolve('/admin/photo-inbox')}?view={view.id}"
					aria-current={view.id === data.view ? 'page' : undefined}
					class="flex min-h-11 items-center rounded-[var(--radius-md)] border px-4 font-semibold {view.id ===
					data.view
						? 'border-brand-dark bg-brand-dark text-white'
						: 'border-brand-mid hover:border-brand-dark'}"
				>
					{view.label}{view.id === data.view ? ` (${data.drops.length})` : ''}
				</a>
			{/each}
		</nav>

		{#if data.drops.length === 0}
			<div class={panel}><p class="text-brand-mid-text">{current.empty}</p></div>
		{:else}
			<ul class="grid gap-4">
				{#each data.drops as drop (drop.id)}
					<li class={panel}>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="min-w-0">
								<h2 class="text-lg font-bold break-words">{drop.item_code}</h2>
								<p class="font-semibold text-brand-red tabular-nums">{formatPrice(drop.price)}</p>
								<p class="mt-1 text-sm text-brand-mid-text">
									Added {when(drop.created_at)}.
									{#if drop.match}
										Already in the store as
										<a
											href={resolve('/admin/edit/[id]', { id: drop.match.id })}
											class="font-semibold text-brand-dark underline underline-offset-2"
											>{drop.match.name}</a
										>
										for {formatPrice(drop.match.price)}.
									{:else}
										No store product has this ID.
									{/if}
								</p>
							</div>
							<div class="flex flex-wrap gap-2">
								{#if data.view === 'new'}
									{@render move(drop, 'removed', 'Remove')}
									{@render move(drop, 'done', 'Mark done')}
								{:else}
									{@render move(drop, 'new', 'Move back')}
								{/if}
							</div>
						</div>
						<ul class="mt-4 flex gap-2 overflow-x-auto">
							{#each drop.urls as url, index (url)}
								<li class="shrink-0">
									<a href={url} target="_blank" rel="noopener noreferrer external">
										<img
											src={url}
											alt="{drop.item_code}, {index + 1} of {drop.urls.length}"
											loading="lazy"
											class="h-32 w-32 rounded-[var(--radius-md)] bg-brand-bg object-cover"
										/>
									</a>
								</li>
							{/each}
						</ul>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>
