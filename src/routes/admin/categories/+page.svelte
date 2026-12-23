<!-- Admin Categories Management -->
<script>
	import { enhance } from '$app/forms';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import {
		panel,
		label as labelClass,
		hint,
		field,
		primaryButton,
		outlineButton,
		dangerButton
	} from '$lib/components/admin/styles.js';

	let { data, form } = $props();

	/** @type {any[]} */
	let categories = $derived(
		[...(data.categories ?? [])].sort((a, b) => a.sort_order - b.sort_order)
	);

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	/** @type {{ id: string, value: string, label: string, sort_order: number, is_active: boolean } | null} */
	let editingCategory = $state(null);
	let newValue = $state('');
	let newLabel = $state('');
	let newSortOrder = $state(0);
	let newIsActive = $state(true);
	let saving = $state(false);
	let dialogError = $state('');

	function openAddModal() {
		editingCategory = null;
		newValue = '';
		newLabel = '';
		newSortOrder = categories.length;
		newIsActive = true;
		dialogError = '';
		dialog?.showModal();
	}

	/**
	 * @param {any} category
	 */
	function openEditModal(category) {
		editingCategory = category;
		newValue = category.value;
		newLabel = category.label;
		newSortOrder = category.sort_order;
		newIsActive = category.is_active;
		dialogError = '';
		dialog?.showModal();
	}

	/** Keeps the dialog open, with what was typed, when saving fails.
	 * @type {import('@sveltejs/kit').SubmitFunction} */
	function save() {
		saving = true;
		dialogError = '';
		return async ({ result, update }) => {
			saving = false;
			if (result.type === 'failure') {
				dialogError = String(result.data?.error ?? 'Could not save. Try again.');
			} else if (result.type === 'error') {
				dialogError = 'Could not save. Check your connection and try again.';
			} else {
				dialog?.close();
				await update();
			}
		};
	}

	/**
	 * @param {string} value
	 */
	function generateLabel(value) {
		// Convert "LIVING ROOM COLLECTION" to "Living Room Collection"
		return value
			.toLowerCase()
			.replace(/_/g, ' ')
			.replace(/\b\w/g, (l) => l.toUpperCase());
	}

	// Auto-generate label from value
	$effect(() => {
		if (!editingCategory && newValue && !newLabel) {
			newLabel = generateLabel(newValue);
		}
	});

	const columns = 'sm:grid-cols-[minmax(0,1fr)_4rem_6rem_11rem]';
</script>

<svelte:head>
	<title>Categories | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title="Categories"
		note="The groups shoppers filter by in the shop. Lower positions show first. Hiding a category removes it from the filter, and its products keep it."
	>
		{#snippet actions()}
			<button type="button" class={primaryButton} onclick={openAddModal}>Add category</button>
		{/snippet}
	</PageHeader>

	{#if form?.error}
		<Notice tone="error">{form.error}</Notice>
	{/if}
	{#if form?.success}
		<Notice tone="success">{form.success}</Notice>
	{/if}

	<div class={panel}>
		{#if categories.length === 0}
			<p class="font-semibold">No categories yet</p>
			<p class="mt-1 text-brand-mid-text">
				Choose "Add category" to make the first group shoppers can filter by.
			</p>
		{:else}
			<div
				class="hidden gap-x-4 border-b border-brand-light pb-3 text-sm font-semibold text-brand-mid-text sm:grid {columns}"
				aria-hidden="true"
			>
				<span>Name</span>
				<span class="text-right">Position</span>
				<span>Status</span>
				<span></span>
			</div>
			<ul class="divide-y divide-brand-light">
				{#each categories as category (category.id)}
					<li
						class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0 sm:py-3 sm:first:pt-3 {columns}"
					>
						<div class="min-w-0 break-words">
							<p class="font-semibold">{category.label}</p>
							<p class="text-sm text-brand-mid-text">
								{category.value}<span class="sm:hidden">, position {category.sort_order}</span>
							</p>
						</div>
						<p class="hidden text-right tabular-nums sm:block">
							<span class="sr-only">Position </span>{category.sort_order}
						</p>
						<div>
							<StatusPill tone={category.is_active ? 'good' : 'neutral'}>
								{category.is_active ? 'Shown' : 'Hidden'}
							</StatusPill>
						</div>
						<div class="col-span-2 grid grid-cols-2 gap-2 sm:col-span-1">
							<button
								type="button"
								class={outlineButton}
								aria-label="Edit {category.label}"
								onclick={() => openEditModal(category)}>Edit</button
							>
							<form method="POST" action="?/delete" class="grid" use:enhance>
								<input type="hidden" name="id" value={category.id} />
								<button
									type="submit"
									class={dangerButton}
									aria-label="Delete {category.label}"
									onclick={(e) => {
										if (
											!confirm(
												`Delete category "${category.label}"?\n\nIts products are not deleted, but shoppers can no longer filter by it.`
											)
										) {
											e.preventDefault();
										}
									}}>Delete</button
								>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<dialog
	bind:this={dialog}
	aria-labelledby="dialog-title"
	class="m-auto w-[calc(100%-2rem)] max-w-lg rounded-[var(--radius-xl)] border border-brand-light bg-white p-4 text-brand-dark backdrop:bg-black/50 sm:p-6"
>
	<form method="POST" action={editingCategory ? '?/update' : '?/create'} use:enhance={save}>
		{#if editingCategory}
			<input type="hidden" name="id" value={editingCategory.id} />
		{/if}

		<h2 id="dialog-title" class="mb-4 text-xl font-bold">
			{editingCategory ? 'Edit category' : 'Add category'}
		</h2>

		{#if dialogError}
			<Notice tone="error">{dialogError}</Notice>
		{/if}

		<div class="space-y-4">
			<div>
				<label for="value" class={labelClass}>Code name</label>
				<input
					type="text"
					name="value"
					id="value"
					bind:value={newValue}
					disabled={!!editingCategory}
					placeholder="DINING COLLECTION"
					autocapitalize="characters"
					autocomplete="off"
					required
					aria-describedby="value-hint"
					class="{field} mt-1.5 disabled:bg-brand-bg disabled:text-brand-mid-text"
				/>
				<p id="value-hint" class={hint}>
					{editingCategory
						? 'Products are matched by this, so it cannot be changed.'
						: 'Products are matched by this. Use the same spelling as in your product list.'}
				</p>
			</div>
			<div>
				<label for="label" class={labelClass}>Name shoppers see</label>
				<input
					type="text"
					name="label"
					id="label"
					bind:value={newLabel}
					placeholder="Dining Collection"
					autocomplete="off"
					required
					class="{field} mt-1.5"
				/>
			</div>
			<div>
				<label for="sort_order" class={labelClass}>Position in the list</label>
				<input
					type="number"
					name="sort_order"
					id="sort_order"
					bind:value={newSortOrder}
					min="0"
					inputmode="numeric"
					required
					aria-describedby="sort-hint"
					class="{field} mt-1.5"
				/>
				<p id="sort-hint" class={hint}>Lower numbers show first.</p>
			</div>
			<label class="flex min-h-11 items-center gap-3 font-semibold">
				<input
					type="checkbox"
					name="is_active"
					bind:checked={newIsActive}
					class="h-5 w-5 rounded border-brand-mid text-brand-dark focus:ring-brand-dark"
				/>
				Show in the shop filter
			</label>
		</div>

		<div class="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
			<button type="button" class={outlineButton} onclick={() => dialog?.close()}>Cancel</button>
			<button type="submit" class={primaryButton} disabled={saving}>
				{saving ? 'Saving' : editingCategory ? 'Save category' : 'Add category'}
			</button>
		</div>
	</form>
</dialog>
