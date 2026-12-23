<!-- Admin Delivery Rates -->
<script>
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import {
		panel,
		label as labelClass,
		field,
		primaryButton,
		outlineButton,
		dangerButton
	} from '$lib/components/admin/styles.js';

	let { data, form } = $props();

	/** @type {any[]} */
	let rates = $derived([...(data.rates ?? [])].sort((a, b) => a.sort_order - b.sort_order));

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	/** @type {any | null} */
	let editingRate = $state(null);
	let newLabel = $state('');
	let newZipStart = $state('');
	let newZipEnd = $state('');
	let newFee = $state(0);
	let newSortOrder = $state(0);
	let newIsActive = $state(true);
	let newIsFallback = $state(false);
	let saving = $state(false);
	let dialogError = $state('');

	function openAddModal() {
		editingRate = null;
		newLabel = '';
		newZipStart = '';
		newZipEnd = '';
		newFee = 0;
		newSortOrder = rates.length;
		newIsActive = true;
		newIsFallback = false;
		dialogError = '';
		dialog?.showModal();
	}

	/** @param {any} rate */
	function openEditModal(rate) {
		editingRate = rate;
		newLabel = rate.label;
		newZipStart = rate.zip_start ?? '';
		newZipEnd = rate.zip_end ?? '';
		newFee = rate.fee;
		newSortOrder = rate.sort_order;
		newIsActive = rate.is_active;
		newIsFallback = rate.is_fallback;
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

	/** @param {string} zip */
	function formatZip(zip) {
		return zip ? String(zip).padStart(5, '0') : '';
	}

	/** @param {any} rate */
	function area(rate) {
		return rate.is_fallback
			? 'All other ZIP codes'
			: `ZIP ${formatZip(rate.zip_start)} to ${formatZip(rate.zip_end)}`;
	}

	const columns = 'sm:grid-cols-[minmax(0,1fr)_5rem_4rem_6rem_11rem]';
	const link = 'font-semibold underline underline-offset-2 hover:text-brand-red';
</script>

<svelte:head>
	<title>Delivery rates | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader title="Delivery rates">
		{#snippet actions()}
			<button type="button" class={primaryButton} onclick={openAddModal}>Add rate</button>
		{/snippet}
	</PageHeader>

	<Notice tone="info">
		<p class="font-semibold">Changes on this page do not change what shoppers pay.</p>
		<p class="mt-1">
			Delivery is now priced by distance from the store. Shoppers see the real prices on the
			<a href={resolve('/delivery')} class={link}>delivery page</a> and the
			<a href={resolve('/shipping-policy')} class={link}>shipping policy</a>, and in their cart and
			at checkout.
		</p>
	</Notice>

	{#if form?.error}
		<Notice tone="error">{form.error}</Notice>
	{/if}
	{#if form?.success}
		<Notice tone="success">{form.success}</Notice>
	{/if}

	<div class={panel}>
		{#if rates.length === 0}
			<p class="font-semibold">No saved rates</p>
			<p class="mt-1 text-brand-mid-text">
				You don't need any. Shoppers are charged by distance, not from this list.
			</p>
		{:else}
			<div
				class="hidden gap-x-4 border-b border-brand-light pb-3 text-sm font-semibold text-brand-mid-text sm:grid {columns}"
				aria-hidden="true"
			>
				<span>Name and area</span>
				<span class="text-right">Fee</span>
				<span class="text-right">Position</span>
				<span>Status</span>
				<span></span>
			</div>
			<ul class="divide-y divide-brand-light">
				{#each rates as rate (rate.id)}
					<li
						class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 first:pt-0 last:pb-0 sm:py-3 sm:first:pt-3 {columns}"
					>
						<div class="min-w-0 break-words">
							<p class="font-semibold">{rate.label}</p>
							<p class="text-sm text-brand-mid-text tabular-nums">{area(rate)}</p>
						</div>
						<p class="text-right font-semibold tabular-nums">
							<span class="sr-only">Fee </span>${Number(rate.fee).toFixed(2)}
						</p>
						<p class="hidden text-right tabular-nums sm:block">
							<span class="sr-only">Position </span>{rate.sort_order}
						</p>
						<div class="col-span-2 sm:col-span-1">
							<StatusPill tone={rate.is_active ? 'good' : 'neutral'}>
								{rate.is_active ? 'Active' : 'Inactive'}
							</StatusPill>
						</div>
						<div class="col-span-2 mt-1 grid grid-cols-2 gap-2 sm:col-span-1 sm:mt-0">
							<button
								type="button"
								class={outlineButton}
								aria-label="Edit {rate.label}"
								onclick={() => openEditModal(rate)}>Edit</button
							>
							<form method="POST" action="?/delete" class="grid" use:enhance>
								<input type="hidden" name="id" value={rate.id} />
								<button
									type="submit"
									class={dangerButton}
									aria-label="Delete {rate.label}"
									onclick={(e) => {
										if (!confirm(`Delete delivery rate "${rate.label}"?`)) e.preventDefault();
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
	<form method="POST" action={editingRate ? '?/update' : '?/create'} use:enhance={save}>
		{#if editingRate}
			<input type="hidden" name="id" value={editingRate.id} />
		{/if}

		<h2 id="dialog-title" class="mb-4 text-xl font-bold">
			{editingRate ? 'Edit delivery rate' : 'Add delivery rate'}
		</h2>

		{#if dialogError}
			<Notice tone="error">{dialogError}</Notice>
		{/if}

		<div class="space-y-4">
			<div>
				<label for="label" class={labelClass}>Name</label>
				<input
					type="text"
					name="label"
					id="label"
					bind:value={newLabel}
					placeholder="Local (Tippecanoe County)"
					autocomplete="off"
					required
					class="{field} mt-1.5"
				/>
			</div>
			<label class="flex min-h-11 items-center gap-3 font-semibold">
				<input
					type="checkbox"
					name="is_fallback"
					bind:checked={newIsFallback}
					class="h-5 w-5 rounded border-brand-mid text-brand-dark focus:ring-brand-dark"
				/>
				Use for all other ZIP codes
			</label>
			{#if !newIsFallback}
				<div class="grid grid-cols-2 gap-3">
					<div>
						<label for="zip_start" class={labelClass}>First ZIP</label>
						<input
							type="text"
							name="zip_start"
							id="zip_start"
							bind:value={newZipStart}
							inputmode="numeric"
							pattern="[0-9]{'{'}5}"
							maxlength="5"
							placeholder="47900"
							required
							class="{field} mt-1.5"
						/>
					</div>
					<div>
						<label for="zip_end" class={labelClass}>Last ZIP</label>
						<input
							type="text"
							name="zip_end"
							id="zip_end"
							bind:value={newZipEnd}
							inputmode="numeric"
							pattern="[0-9]{'{'}5}"
							maxlength="5"
							placeholder="47999"
							required
							class="{field} mt-1.5"
						/>
					</div>
				</div>
			{/if}
			<div class="grid grid-cols-2 gap-3">
				<div>
					<label for="fee" class={labelClass}>Fee in dollars</label>
					<input
						type="number"
						name="fee"
						id="fee"
						bind:value={newFee}
						min="0"
						step="0.01"
						inputmode="decimal"
						required
						class="{field} mt-1.5"
					/>
				</div>
				<div>
					<label for="sort_order" class={labelClass}>Position</label>
					<input
						type="number"
						name="sort_order"
						id="sort_order"
						bind:value={newSortOrder}
						min="0"
						inputmode="numeric"
						required
						class="{field} mt-1.5"
					/>
				</div>
			</div>
			<label class="flex min-h-11 items-center gap-3 font-semibold">
				<input
					type="checkbox"
					name="is_active"
					bind:checked={newIsActive}
					class="h-5 w-5 rounded border-brand-mid text-brand-dark focus:ring-brand-dark"
				/>
				Active
			</label>
		</div>

		<div class="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
			<button type="button" class={outlineButton} onclick={() => dialog?.close()}>Cancel</button>
			<button type="submit" class={primaryButton} disabled={saving}>
				{saving ? 'Saving' : editingRate ? 'Save rate' : 'Add rate'}
			</button>
		</div>
	</form>
</dialog>
