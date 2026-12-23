<script>
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import ProductFields from '$lib/components/admin/ProductFields.svelte';
	import { outlineButton } from '$lib/components/admin/styles.js';
	import { formatBytes } from '$lib/utils/imageCompression.js';

	/** @typedef {{ id: string, name: string, slug: string, description: string, price: number, category: string, image_url: string[], in_stock: boolean, dimensions: { width?: number, height?: number, depth?: number, unit?: string } | null, colors: string[] | null, created_at: string, stock_quantity: number | null, bundle_component_ids: string[] | null }} Product */
	/** @typedef {{ id: string, value: string, label: string, sort_order: number, is_active: boolean }} Category */

	let { data, form } = $props();

	/** @type {any} */
	let anyData = $derived(data);
	/** @type {any} */
	let anyForm = $derived(form);

	/** @type {Product} */
	let product = $derived(anyData.product);

	/** @type {Category[]} */
	let categories = $derived(anyData.categories ?? []);
	let submitting = $state(false);
	let clientError = $state('');
	let errorBox = $state(/** @type {HTMLElement | undefined} */ (undefined));
	let errorText = $derived(clientError || anyForm?.error);

	/** @type {string[]} */
	let colors = $state([]);

	/** @type {any[]} */
	let imageItems = $state([]);

	$effect(() => {
		colors = anyData.product?.colors ?? [];
		imageItems = /** @type {string[]} */ (anyData.product?.image_url ?? []).map((url, index) => ({
			id: `existing:${url}:${index}`,
			kind: 'existing',
			url
		}));
	});

	// Safety margin under Vercel's default ~4.5MB serverless body limit. Only
	// newly-added photos count against it — existing ones travel as URL
	// strings in imageOrder, not re-uploaded bytes.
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
		const totalNewBytes = imageItems
			.filter((item) => item.kind === 'new')
			.reduce((sum, item) => sum + (item.file?.size ?? 0), 0);
		if (totalNewBytes > MAX_TOTAL_BYTES) {
			clientError = `The new photos are too large together (${formatBytes(totalNewBytes)}). Remove one and try again.`;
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
	<title>Edit product | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<div class="max-w-5xl">
		<PageHeader
			title="Edit product"
			back={{ href: resolve('/admin/inventory'), label: 'Inventory' }}
		>
			{#snippet actions()}
				<a href={resolve('/product/[slug]', { slug: product.slug })} class={outlineButton}
					>View in store</a
				>
			{/snippet}
		</PageHeader>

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

				/** @type {string[]} */
				const imageOrder = [];
				for (const item of imageItems) {
					if (item.kind === 'existing') {
						imageOrder.push(item.url);
					} else {
						imageOrder.push(`new:${item.id}`);
						formData.append('newImages', item.file);
						formData.append('newImageIds', item.id);
					}
				}
				formData.set('imageOrder', JSON.stringify(imageOrder));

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
			<!-- Keyed so another product never inherits what was typed for this one. -->
			{#key product.id}
				<ProductFields
					{product}
					form={anyForm}
					{categories}
					bind:images={imageItems}
					bind:colors
					busy={submitting}
					submitLabel="Save changes"
				/>
			{/key}
		</form>
	</div>
</div>
