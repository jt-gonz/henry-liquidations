<!-- Private page for sending in product photos with an ID and a price. No login. -->
<script>
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import ImageManager from '$lib/components/admin/ImageManager.svelte';
	import Notice from '$lib/components/admin/Notice.svelte';
	import {
		panel,
		label,
		field,
		primaryButton,
		outlineButton,
		dangerButton
	} from '$lib/components/admin/styles.js';
	import { formatPrice } from '$lib/utils/price.js';

	let { data } = $props();

	/** @type {any[]} */
	let photos = $state([]);
	let itemCode = $state('');
	let price = $state('');

	let progress = $state('');
	let problem = $state('');
	let savedCode = $state('');
	/** @type {HTMLElement | undefined} */
	let top = $state();

	// The id and the photos already sent survive a failed save, so trying again
	// carries on from there.
	let id = '';
	/** @type {Record<string, string>} Photo id to stored path. */
	let sent = {};

	let preparing = $derived(photos.some((p) => p.compressing));

	let editing = $state('');
	let editCode = $state('');
	let editPrice = $state('');
	let changing = $state(false);
	let listProblem = $state('');

	/**
	 * @param {string} path
	 * @param {RequestInit} init
	 * @returns {Promise<any>} The answer. Throws an Error worth showing.
	 */
	async function send(path, init) {
		let response;
		try {
			response = await fetch(path, {
				...init,
				headers: { ...init.headers, 'x-photo-key': data.key }
			});
		} catch {
			throw new Error('No connection. Nothing was lost, so try again.');
		}
		const body = await response.json().catch(() => null);
		if (!response.ok) throw new Error(body?.error ?? 'Something went wrong. Try again.');
		return body;
	}

	/** @param {string} method @param {object} body */
	const sendJson = (method, body) =>
		send('/api/photo-drop', {
			method,
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});

	/** @param {SubmitEvent} event */
	async function save(event) {
		event.preventDefault();
		if (progress) return;
		problem = '';
		savedCode = '';
		if (photos.length === 0) {
			problem = 'Add at least one photo.';
			return;
		}
		id ||= crypto.randomUUID();
		try {
			for (const [index, photo] of photos.entries()) {
				if (sent[photo.id]) continue;
				progress = `Sending photo ${index + 1} of ${photos.length}`;
				const { path } = await send(`/api/photo-drop/photo?item=${id}`, {
					method: 'PUT',
					headers: { 'content-type': photo.file.type },
					body: photo.file
				});
				sent[photo.id] = path;
			}
			progress = 'Saving';
			await sendJson('POST', {
				id,
				item_code: itemCode,
				price,
				photos: photos.map((p) => sent[p.id])
			});
		} catch (e) {
			problem = /** @type {Error} */ (e).message;
			progress = '';
			return;
		}

		savedCode = itemCode.trim();
		for (const photo of photos) URL.revokeObjectURL(photo.url);
		photos = [];
		itemCode = '';
		price = '';
		id = '';
		sent = {};
		progress = '';
		await tick();
		top?.scrollIntoView({ block: 'start' });
		await invalidateAll();
	}

	/** @param {any} drop */
	function startEdit(drop) {
		editing = drop.id;
		editCode = drop.item_code;
		editPrice = String(drop.price);
		listProblem = '';
	}

	/** @param {object} body */
	async function change(body) {
		changing = true;
		listProblem = '';
		try {
			await sendJson('PATCH', { id: editing, ...body });
			await invalidateAll();
			editing = '';
		} catch (e) {
			listProblem = /** @type {Error} */ (e).message;
		}
		changing = false;
	}
</script>

<svelte:head>
	<title>Add product photos | Henry's Liquidation Store</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<svelte:window
	onbeforeunload={(e) => {
		if (photos.length > 0) e.preventDefault();
	}}
/>

<div bind:this={top} class="mx-auto max-w-2xl px-4 py-6 sm:px-6">
	<h1 class="mb-5 text-3xl font-extrabold">Add a product</h1>

	{#if savedCode}
		<Notice tone="success">{savedCode} is saved. You can add the next one.</Notice>
	{/if}

	<form onsubmit={save} class={panel}>
		<fieldset disabled={!!progress} class="grid gap-5">
			<div>
				<p class="{label} mb-1.5">Photos</p>
				<ImageManager bind:items={photos} />
			</div>
			<div class="grid gap-5 sm:grid-cols-2">
				<div>
					<label for="item-code" class={label}>Product ID</label>
					<input
						id="item-code"
						bind:value={itemCode}
						required
						maxlength="60"
						autocomplete="off"
						autocapitalize="characters"
						autocorrect="off"
						spellcheck="false"
						class="{field} mt-1.5"
					/>
				</div>
				<div>
					<label for="price" class={label}>Price in dollars</label>
					<input
						id="price"
						bind:value={price}
						required
						inputmode="decimal"
						autocomplete="off"
						class="{field} mt-1.5"
					/>
				</div>
			</div>
			{#if problem}
				<Notice tone="error" class="!mb-0">{problem}</Notice>
			{/if}
			<button type="submit" disabled={preparing} class="{primaryButton} min-h-12 w-full">
				{progress || (preparing ? 'Preparing photos' : 'Save product')}
			</button>
		</fieldset>
		<p class="sr-only" role="status">{progress}</p>
	</form>

	<h2 class="mt-8 mb-3 text-lg font-bold">
		Saved so far
		<span class="font-normal text-brand-mid-text tabular-nums">({data.drops.length})</span>
	</h2>
	{#if data.drops.length === 0}
		<p class="text-brand-mid-text">Products you save will show here.</p>
	{:else}
		<ul class="divide-y divide-brand-light border-y border-brand-light">
			{#each data.drops as drop (drop.id)}
				<li class="py-3">
					<div class="flex items-center gap-3">
						<div class="h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-brand-bg">
							{#if drop.urls[0]}
								<img src={drop.urls[0]} alt="" loading="lazy" class="h-full w-full object-cover" />
							{/if}
						</div>
						<div class="min-w-0 flex-1">
							<p class="font-semibold break-words">{drop.item_code}</p>
							<p class="text-sm text-brand-mid-text">
								{formatPrice(drop.price)}, {drop.photos.length}
								{drop.photos.length === 1 ? 'photo' : 'photos'}
							</p>
						</div>
						{#if editing !== drop.id}
							<button
								type="button"
								class={outlineButton}
								disabled={changing}
								aria-label="Edit {drop.item_code}"
								onclick={() => startEdit(drop)}>Edit</button
							>
						{/if}
					</div>
					{#if editing === drop.id}
						<form
							class="mt-3 grid gap-3"
							onsubmit={(e) => {
								e.preventDefault();
								change({ item_code: editCode, price: editPrice });
							}}
						>
							<div class="grid grid-cols-2 gap-3">
								<div>
									<label for="edit-code" class={label}>Product ID</label>
									<input
										id="edit-code"
										bind:value={editCode}
										required
										maxlength="60"
										autocomplete="off"
										class="{field} mt-1.5"
									/>
								</div>
								<div>
									<label for="edit-price" class={label}>Price in dollars</label>
									<input
										id="edit-price"
										bind:value={editPrice}
										required
										inputmode="decimal"
										autocomplete="off"
										class="{field} mt-1.5"
									/>
								</div>
							</div>
							{#if listProblem}
								<Notice tone="error" class="!mb-0">{listProblem}</Notice>
							{/if}
							<div class="flex flex-wrap gap-2">
								<button type="submit" class={primaryButton} disabled={changing}>Save</button>
								<button
									type="button"
									class={outlineButton}
									disabled={changing}
									onclick={() => (editing = '')}>Cancel</button
								>
								<button
									type="button"
									class="{dangerButton} ml-auto"
									disabled={changing}
									onclick={() => {
										if (confirm(`Remove ${drop.item_code}?`)) change({ remove: true });
									}}>Remove</button
								>
							</div>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
