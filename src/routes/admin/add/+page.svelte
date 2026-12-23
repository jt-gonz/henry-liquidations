<!-- Add Product Page -->
<script>
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import ProductFields from '$lib/components/admin/ProductFields.svelte';
	import { formatBytes } from '$lib/utils/imageCompression.js';

	let { data, form } = $props();
	/** @type {{ id: string, value: string, label: string, sort_order: number, is_active: boolean }[]} */
	let categories = $derived(/** @type {any} */ (data).categories ?? []);
	let submitting = $state(false);
	let clientError = $state('');
	let errorBox = $state(/** @type {HTMLElement | undefined} */ (undefined));
	let errorText = $derived(clientError || /** @type {any} */ (form)?.error);

	/** @type {string[]} */
	let colors = $state([]);

	/** @type {any[]} */
	let imageItems = $state([]);

	// Safety margin under Vercel's default ~4.5MB serverless body limit.
	const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

	function validateBeforeSubmit() {
		if (imageItems.length === 0) {
			clientError = 'Add at least one product photo.';
			return false;
		}
		if (imageItems.some((item) => item.compressing)) {
			clientError = 'Photos are still being prepared. Wait a moment, then try again.';
			return false;
		}
		const totalBytes = imageItems.reduce((sum, item) => sum + (item.file?.size ?? 0), 0);
		if (totalBytes > MAX_TOTAL_BYTES) {
			clientError = `The photos are too large together (${formatBytes(totalBytes)}). Remove one and try again.`;
			return false;
		}
		clientError = '';
		return true;
	}

	/** Errors show at the top, far above the save button that was just tapped. */
	async function showError() {
		await tick();
		errorBox?.scrollIntoView({ block: 'start' });
	}
</script>

<svelte:head>
	<title>Add product | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<div class="max-w-5xl">
		<PageHeader
			title="Add product"
			back={{ href: resolve('/admin/inventory'), label: 'Inventory' }}
		/>

		<div bind:this={errorBox} class="scroll-mt-24">
			{#if errorText}
				<Notice tone="error">{errorText}</Notice>
			{/if}
		</div>

		<form
			method="POST"
			enctype="multipart/form-data"
			use:enhance={({ formData, cancel }) => {
				if (!validateBeforeSubmit()) {
					cancel();
					showError();
					return;
				}

				for (const item of imageItems) {
					if (item.file) formData.append('images', item.file);
				}

				submitting = true;
				return async ({ result, update }) => {
					// An unexpected error would replace the page and lose what was typed.
					if (result.type === 'error') {
						clientError = 'That did not save. Check your connection and try again.';
					} else {
						await update({ reset: false });
					}
					submitting = false;
					if (result.type === 'failure' || result.type === 'error') showError();
				};
			}}
		>
			<ProductFields
				{form}
				{categories}
				bind:images={imageItems}
				bind:colors
				busy={submitting}
				submitLabel="Add product"
			/>
		</form>
	</div>
</div>
