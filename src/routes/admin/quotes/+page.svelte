<!-- Admin: Manage Quotes -->
<script>
	let { data, form } = $props();
	/** @type {any} */
	let anyData = $derived(data);
</script>

<svelte:head>
	<title>Customer Quotes | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<h1 class="mb-6 text-3xl font-extrabold text-brand-dark">Customer Quotes</h1>

	{#if form?.quoteError}
		<div class="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
			{form.quoteError}
		</div>
	{/if}

	{#if form?.quoteAdded}
		<div class="mb-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-700">
			Quote added successfully.
		</div>
	{/if}

	{#if form?.quoteDeleted}
		<div class="mb-4 rounded-md bg-green-50 px-4 py-3 text-sm text-green-700">
			Quote deleted successfully.
		</div>
	{/if}

	<!-- Add Quote Form -->
	<form
		method="POST"
		action="?/addQuote"
		class="mb-8 rounded-[var(--radius-xl)] bg-brand-bg p-6 ring-1 ring-brand-light"
	>
		<h2 class="mb-4 text-sm font-semibold text-brand-dark">Add New Quote</h2>
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<div class="sm:col-span-2">
				<label for="quote" class="block text-sm font-medium text-brand-dark">Quote</label>
				<textarea
					id="quote"
					name="quote"
					rows="2"
					required
					placeholder="Great quality furniture at amazing prices!"
					class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
				></textarea>
			</div>
			<div>
				<label for="reviewer" class="block text-sm font-medium text-brand-dark">Reviewer Name</label
				>
				<input
					id="reviewer"
					name="reviewer"
					type="text"
					required
					placeholder="Jane D."
					class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
				/>
			</div>
			<div class="flex items-end">
				<button
					type="submit"
					class="min-h-11 rounded-md bg-brand-action px-4 py-2 text-sm font-medium text-white hover:bg-brand-action-hover"
				>
					Add Quote
				</button>
			</div>
		</div>
	</form>

	<!-- Existing Quotes -->
	{#if anyData.quotes.length === 0}
		<p class="text-sm text-brand-mid-text">No quotes yet. Add one above.</p>
	{:else}
		<div class="space-y-3">
			{#each anyData.quotes as q (q.id)}
				<div
					class="flex items-start justify-between rounded-[var(--radius-xl)] bg-white p-4 ring-1 ring-brand-light"
				>
					<div class="min-w-0 flex-1">
						<p class="text-sm text-brand-dark">"{q.quote}"</p>
						<p class="mt-1 text-xs text-brand-mid-text">— {q.reviewer}</p>
					</div>
					<form method="POST" action="?/deleteQuote" class="ml-4 shrink-0">
						<input type="hidden" name="id" value={q.id} />
						<button
							type="submit"
							class="text-xs text-red-600 hover:text-red-800"
							onclick={(e) => {
								if (!confirm('Delete this quote?')) e.preventDefault();
							}}
						>
							Delete
						</button>
					</form>
				</div>
			{/each}
		</div>
		<p class="mt-4 text-sm text-brand-mid-text">
			{anyData.quotes.length} quote{anyData.quotes.length === 1 ? '' : 's'} total
		</p>
	{/if}
</div>
