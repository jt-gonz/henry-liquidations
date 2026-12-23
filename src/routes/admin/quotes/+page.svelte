<!-- Admin: Manage Quotes -->
<script>
	import { enhance } from '$app/forms';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import {
		panel,
		label,
		field,
		primaryButton,
		dangerButton
	} from '$lib/components/admin/styles.js';

	let { data, form } = $props();
	/** @type {any[]} */
	let quotes = $derived(/** @type {any} */ (data).quotes);
</script>

<svelte:head>
	<title>Customer quotes | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader title="Customer quotes" note="Kind words from customers, shown on the home page." />

	{#if form?.quoteError}
		<Notice tone="error">{form.quoteError}</Notice>
	{/if}
	{#if form?.quoteAdded}
		<Notice tone="success">Quote added.</Notice>
	{/if}
	{#if form?.quoteDeleted}
		<Notice tone="success">Quote deleted.</Notice>
	{/if}

	<!-- enhance keeps what was typed if saving fails -->
	<form method="POST" action="?/addQuote" class={panel} use:enhance>
		<h2 class="mb-4 text-lg font-bold">Add a quote</h2>
		<div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
			<div class="sm:col-span-2">
				<label for="quote" class={label}>What they said</label>
				<textarea
					id="quote"
					name="quote"
					rows="3"
					required
					placeholder="Great furniture at good prices."
					class="{field} mt-1.5"
				></textarea>
			</div>
			<div>
				<label for="reviewer" class={label}>Customer name</label>
				<input
					id="reviewer"
					name="reviewer"
					type="text"
					required
					autocomplete="off"
					placeholder="Jane D."
					class="{field} mt-1.5"
				/>
			</div>
			<button type="submit" class={primaryButton}>Add quote</button>
		</div>
	</form>

	<h2 class="mt-8 mb-3 text-lg font-bold">
		Saved quotes <span class="font-normal text-brand-mid-text tabular-nums">({quotes.length})</span>
	</h2>
	<div class={panel}>
		{#if quotes.length === 0}
			<p class="font-semibold">No quotes yet</p>
			<p class="mt-1 text-brand-mid-text">Add one above and it will show on the home page.</p>
		{:else}
			<ul class="divide-y divide-brand-light">
				{#each quotes as q (q.id)}
					<li
						class="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-4"
					>
						<div class="min-w-0 break-words">
							<p>"{q.quote}"</p>
							<p class="mt-1 text-sm text-brand-mid-text">{q.reviewer}</p>
						</div>
						<form method="POST" action="?/deleteQuote" class="justify-self-start" use:enhance>
							<input type="hidden" name="id" value={q.id} />
							<button
								type="submit"
								class={dangerButton}
								aria-label="Delete the quote from {q.reviewer}"
								onclick={(e) => {
									if (!confirm(`Delete the quote from ${q.reviewer}?`)) e.preventDefault();
								}}>Delete</button
							>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>
