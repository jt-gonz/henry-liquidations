<!-- Private page for sending in photos of a product and its ID, with a price. No login. -->
<script>
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import ImageManager from '$lib/components/admin/ImageManager.svelte';
	import Notice from '$lib/components/admin/Notice.svelte';
	import { panel, field, primaryButton, dangerButton } from '$lib/components/admin/styles.js';
	import { formatPrice } from '$lib/utils/price.js';

	let { data } = $props();

	/** @type {any[]} */
	let photos = $state([]);
	/** @type {any[]} */
	let tagPhotos = $state([]);
	let price = $state('');

	let progress = $state('');
	let problem = $state('');
	let added = $state(false);
	/** @type {HTMLElement | undefined} */
	let top = $state();

	// The id and the photos already sent survive a failed save, so trying again
	// carries on from there.
	let id = '';
	/** @type {Record<string, string>} Photo id to stored path. */
	let sent = {};

	let preparing = $derived([...photos, ...tagPhotos].some((p) => p.compressing));

	let removing = $state('');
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
	async function add(event) {
		event.preventDefault();
		if (progress) return;
		added = false;
		problem = '';
		if (photos.length === 0) problem = 'Add at least one photo of the product.';
		else if (tagPhotos.length === 0) problem = 'Add a photo of the ID.';
		if (problem) return;

		id ||= crypto.randomUUID();
		const all = [...photos, ...tagPhotos];
		try {
			for (const [index, photo] of all.entries()) {
				if (sent[photo.id]) continue;
				progress = `Sending photo ${index + 1} of ${all.length}`;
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
				price,
				photos: photos.map((p) => sent[p.id]),
				tag_photos: tagPhotos.map((p) => sent[p.id])
			});
		} catch (e) {
			problem = /** @type {Error} */ (e).message;
			progress = '';
			return;
		}

		for (const photo of all) URL.revokeObjectURL(photo.url);
		photos = [];
		tagPhotos = [];
		price = '';
		id = '';
		sent = {};
		progress = '';
		added = true;
		await tick();
		top?.scrollIntoView({ block: 'start' });
		await invalidateAll();
	}

	/** @param {string} dropId */
	async function remove(dropId) {
		if (!confirm('Remove this product?')) return;
		removing = dropId;
		listProblem = '';
		try {
			await sendJson('DELETE', { id: dropId });
			await invalidateAll();
		} catch (e) {
			listProblem = /** @type {Error} */ (e).message;
		}
		removing = '';
	}

	/** @param {string} iso */
	const when = (iso) =>
		new Date(iso).toLocaleString('en-US', {
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			timeZone: 'America/Indiana/Indianapolis'
		});
</script>

<svelte:head>
	<title>Add product photos | Henry's Liquidation Store</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<svelte:window
	onbeforeunload={(e) => {
		if (photos.length + tagPhotos.length > 0) e.preventDefault();
	}}
/>

{#snippet thumbnail(/** @type {string | undefined} */ url, /** @type {string} */ alt)}
	<div class="h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-brand-bg">
		{#if url}
			<img src={url} {alt} loading="lazy" class="h-full w-full object-cover" />
		{/if}
	</div>
{/snippet}

<div bind:this={top} class="mx-auto max-w-2xl px-4 py-6 sm:px-6">
	<h1 class="mb-5 text-3xl font-extrabold">Add a product</h1>

	{#if added}
		<Notice tone="success">Product added. You can start the next one.</Notice>
	{/if}

	<form onsubmit={add} class={panel}>
		<fieldset disabled={!!progress} class="grid gap-6">
			<section>
				<h2 class="mb-2 text-lg font-bold">Product photos</h2>
				<ImageManager bind:items={photos} />
			</section>
			<section>
				<h2 class="mb-2 text-lg font-bold">Photo of the ID</h2>
				<ImageManager bind:items={tagPhotos} maxImages={3} ordered={false} />
			</section>
			<div>
				<label for="price" class="text-lg font-bold">Price in dollars</label>
				<input
					id="price"
					bind:value={price}
					required
					inputmode="decimal"
					autocomplete="off"
					class="{field} mt-2"
				/>
			</div>
			{#if problem}
				<Notice tone="error" class="!mb-0">{problem}</Notice>
			{/if}
			<button type="submit" disabled={preparing} class="{primaryButton} min-h-12 w-full">
				{progress || (preparing ? 'Preparing photos' : 'Add product')}
			</button>
		</fieldset>
		<p class="sr-only" role="status">{progress}</p>
	</form>

	<h2 class="mt-8 mb-3 text-lg font-bold">
		Added so far
		<span class="font-normal text-brand-mid-text tabular-nums">({data.drops.length})</span>
	</h2>
	{#if listProblem}
		<Notice tone="error">{listProblem}</Notice>
	{/if}
	{#if data.drops.length === 0}
		<p class="text-brand-mid-text">Products you add will show here.</p>
	{:else}
		<ul class="divide-y divide-brand-light border-y border-brand-light">
			{#each data.drops as drop (drop.id)}
				<li class="flex flex-wrap items-center gap-3 py-3">
					{@render thumbnail(drop.urls[0], 'Product')}
					{@render thumbnail(drop.tagUrls[0], 'ID')}
					<p class="min-w-0 flex-1 text-sm text-brand-mid-text">
						<span class="text-base font-semibold text-brand-dark">{formatPrice(drop.price)}</span>
						<br />
						{when(drop.created_at)},
						{drop.photos.length}
						{drop.photos.length === 1 ? 'photo' : 'photos'}
					</p>
					<button
						type="button"
						class={dangerButton}
						disabled={!!removing}
						aria-label="Remove the product added {when(drop.created_at)}"
						onclick={() => remove(drop.id)}>Remove</button
					>
				</li>
			{/each}
		</ul>
	{/if}
</div>
