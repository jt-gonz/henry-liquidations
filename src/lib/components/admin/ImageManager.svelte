<script>
	import { compressImage, formatBytes } from '$lib/utils/imageCompression.js';

	/**
	 * @typedef {{
	 *   id: string,
	 *   kind: 'existing' | 'new',
	 *   url: string,
	 *   file?: File,
	 *   originalSize?: number,
	 *   compressedSize?: number,
	 *   compressing?: boolean
	 * }} ImageItem
	 */

	/**
	 * `ordered` is for product photos, where the first one leads. Turn it off
	 * when the order means nothing, and the main photo and move buttons go away.
	 * @type {{ items: ImageItem[], maxImages?: number, ordered?: boolean }}
	 */
	let { items = $bindable([]), maxImages = 12, ordered = true } = $props();

	let isDragging = $state(false);
	let capMessage = $state('');
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let capMessageTimeout;

	/** @type {HTMLInputElement | undefined} */
	let fileInput = $state();

	let atCapacity = $derived(items.length >= maxImages);

	/** @param {FileList | File[] | null} fileList */
	function addFiles(fileList) {
		if (!fileList) return;
		const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
		if (files.length === 0) return;

		const availableSlots = maxImages - items.length;
		const filesToAdd = files.slice(0, Math.max(0, availableSlots));

		if (filesToAdd.length < files.length) {
			clearTimeout(capMessageTimeout);
			capMessage = `Added ${filesToAdd.length} of ${files.length}. A product can have ${maxImages} photos.`;
			capMessageTimeout = setTimeout(() => (capMessage = ''), 4000);
		}

		for (const file of filesToAdd) {
			const id = crypto.randomUUID();
			const previewUrl = URL.createObjectURL(file);

			items = [
				...items,
				{ id, kind: 'new', url: previewUrl, file, originalSize: file.size, compressing: true }
			];

			compressImage(file).then((result) => {
				items = items.map((item) =>
					item.id === id
						? {
								...item,
								file: result.file,
								originalSize: result.originalSize,
								compressedSize: result.compressedSize,
								compressing: false
							}
						: item
				);
			});
		}
	}

	/** @param {Event} e */
	function handleFileInputChange(e) {
		const input = /** @type {HTMLInputElement} */ (e.target);
		addFiles(input.files);
		input.value = '';
	}

	/** @param {DragEvent} e */
	function handleDrop(e) {
		e.preventDefault();
		isDragging = false;
		addFiles(e.dataTransfer?.files ?? null);
	}

	/** @param {string} id */
	function removeItem(id) {
		const item = items.find((i) => i.id === id);
		if (item?.kind === 'new') {
			URL.revokeObjectURL(item.url);
		}
		items = items.filter((i) => i.id !== id);
	}

	/**
	 * @param {string} id
	 * @param {-1 | 1} direction
	 */
	function moveItem(id, direction) {
		const index = items.findIndex((i) => i.id === id);
		const target = index + direction;
		if (index === -1 || target < 0 || target >= items.length) return;

		const next = [...items];
		[next[index], next[target]] = [next[target], next[index]];
		items = next;
	}

	/** One tap instead of many moves when a later photo should lead. @param {string} id */
	function makeMain(id) {
		items = [...items.filter((i) => i.id === id), ...items.filter((i) => i.id !== id)];
	}

	/** @param {DragEvent} e */
	function handleDragOver(e) {
		e.preventDefault();
		isDragging = true;
	}

	const control =
		'flex min-h-11 flex-1 items-center justify-center hover:bg-brand-bg disabled:pointer-events-none disabled:opacity-25';
</script>

{#snippet camera()}
	<svg
		class="h-7 w-7 text-brand-mid-text"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path
			d="M4 8.5A1.5 1.5 0 015.5 7h2L9 4.5h6L16.5 7h2A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z"
		/>
		<circle cx="12" cy="13" r="3.5" />
	</svg>
{/snippet}

{#snippet addTile(/** @type {string} */ text, /** @type {string} */ shape)}
	<button
		type="button"
		onclick={() => fileInput?.click()}
		ondragover={handleDragOver}
		ondragleave={() => (isDragging = false)}
		ondrop={handleDrop}
		class="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border-2 border-dashed px-2 text-center font-semibold text-brand-dark hover:border-brand-dark {shape} {isDragging
			? 'border-brand-dark bg-brand-bg'
			: 'border-brand-mid'}"
	>
		{@render camera()}
		{text}
	</button>
{/snippet}

<div>
	<!-- No `capture`, so iPhones offer both the camera and the photo library. -->
	<input
		bind:this={fileInput}
		type="file"
		accept="image/*"
		multiple
		onchange={handleFileInputChange}
		class="hidden"
	/>

	{#if items.length === 0}
		{@render addTile('Take or choose photos', 'min-h-40')}
		{#if ordered}
			<p class="mt-1.5 text-sm text-brand-mid-text">
				Add at least one. The first is the main photo.
			</p>
		{/if}
	{:else}
		<ul class="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
			{#each items as item, index (item.id)}
				<li
					class="min-w-0 overflow-hidden rounded-[var(--radius-md)] border border-brand-light bg-white"
				>
					<div class="relative aspect-square bg-brand-bg">
						<img
							src={item.url}
							alt="Product {index + 1} of {items.length}"
							class="h-full w-full object-cover {item.compressing ? 'opacity-50' : ''}"
						/>

						{#if item.compressing}
							<div class="absolute inset-0 flex items-center justify-center" role="status">
								<span
									class="h-6 w-6 animate-spin rounded-full border-2 border-brand-dark/25 border-t-brand-dark"
									aria-hidden="true"
								></span>
								<span class="sr-only">Preparing photo</span>
							</div>
						{/if}

						{#if item.kind === 'new' && !item.compressing && item.compressedSize != null}
							<span
								class="absolute top-1.5 right-1.5 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white"
							>
								{formatBytes(item.compressedSize)}
							</span>
						{/if}

						{#if !ordered}
							<!-- No main photo -->
						{:else if index === 0}
							<span
								class="absolute inset-x-0 bottom-0 flex min-h-11 items-center justify-center bg-brand-dark text-sm font-semibold text-white"
							>
								Main photo
							</span>
						{:else}
							<button
								type="button"
								onclick={() => makeMain(item.id)}
								aria-label="Make photo {index + 1} the main photo"
								class="absolute inset-x-0 bottom-0 flex min-h-11 items-center justify-center bg-white/90 text-sm font-semibold text-brand-dark hover:bg-white"
							>
								Make main
							</button>
						{/if}
					</div>

					<div class="flex divide-x divide-brand-light border-t border-brand-light text-brand-dark">
						{#if ordered}
							<button
								type="button"
								onclick={() => moveItem(item.id, -1)}
								disabled={index === 0}
								aria-label="Move photo {index + 1} earlier"
								class={control}
							>
								{@render stroke('M14.5 6l-6 6 6 6')}
							</button>
							<button
								type="button"
								onclick={() => moveItem(item.id, 1)}
								disabled={index === items.length - 1}
								aria-label="Move photo {index + 1} later"
								class={control}
							>
								{@render stroke('M9.5 6l6 6-6 6')}
							</button>
						{/if}
						<button
							type="button"
							onclick={() => removeItem(item.id)}
							aria-label="Remove photo {index + 1}"
							class="{control} text-red-700"
						>
							{@render stroke('M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 10.5v5M14 10.5v5')}
						</button>
					</div>
				</li>
			{/each}
			{#if !atCapacity}
				<li class="min-w-0">{@render addTile('Add photos', 'aspect-square')}</li>
			{/if}
		</ul>
		{#if atCapacity}
			<p class="mt-2 text-sm text-brand-mid-text">
				That is {maxImages} photos, the most allowed. Remove one to add another.
			</p>
		{/if}
	{/if}

	{#if capMessage}
		<p class="mt-2 text-sm text-red-700" role="status">{capMessage}</p>
	{/if}
</div>

{#snippet stroke(/** @type {string} */ d)}
	<svg
		class="h-5 w-5"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path {d} />
	</svg>
{/snippet}
