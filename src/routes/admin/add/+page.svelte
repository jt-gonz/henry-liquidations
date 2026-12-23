<!-- Add Product Page -->
<script>
	import { enhance } from '$app/forms';
	import ImageManager from '$lib/components/admin/ImageManager.svelte';
	import ColorPicker from '$lib/components/admin/ColorPicker.svelte';
	import { formatBytes } from '$lib/utils/imageCompression.js';

	let { data, form } = $props();
	/** @type {any} */
	let anyForm = $derived(form);
	/** @type {{ id: string, value: string, label: string, sort_order: number, is_active: boolean }[]} */
	let categories = $derived(/** @type {any} */ (data).categories ?? []);
	let submitting = $state(false);
	let clientError = $state('');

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
			clientError = 'Please wait for photo compression to finish.';
			return false;
		}
		const totalBytes = imageItems.reduce((sum, item) => sum + (item.file?.size ?? 0), 0);
		if (totalBytes > MAX_TOTAL_BYTES) {
			clientError = `Total photo size (${formatBytes(totalBytes)}) is too large — remove a photo and try again.`;
			return false;
		}
		clientError = '';
		return true;
	}
</script>

<svelte:head>
	<title>Add Product | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
	<div class="mb-6 flex items-center justify-between">
		<h1 class="text-3xl font-extrabold text-brand-dark">Add New Product</h1>
		<a href="/admin/inventory" class="text-sm font-medium text-brand-mid-text hover:text-brand-dark"
			>Cancel</a
		>
	</div>

	{#if form?.error}
		<div class="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
			{form.error}
		</div>
	{/if}
	{#if clientError}
		<div class="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
			{clientError}
		</div>
	{/if}

	<form
		method="POST"
		enctype="multipart/form-data"
		class="space-y-6"
		use:enhance={({ formData, cancel }) => {
			if (!validateBeforeSubmit()) {
				cancel();
				return;
			}

			for (const item of imageItems) {
				if (item.file) formData.append('images', item.file);
			}

			submitting = true;
			return async ({ update }) => {
				submitting = false;
				update();
			};
		}}
	>
		<!-- Basic Info -->
		<div class="rounded-[var(--radius-xl)] bg-white p-6 ring-1 ring-brand-light">
			<h2 class="mb-4 text-sm font-bold text-brand-dark">Basic Info</h2>
			<div class="space-y-4">
				<div>
					<label for="name" class="block text-sm font-medium text-brand-dark">Product Name</label>
					<input
						id="name"
						name="name"
						type="text"
						required
						value={form?.name ?? ''}
						class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
					/>
				</div>

				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<div>
						<label for="price" class="block text-sm font-medium text-brand-dark">Price ($)</label>
						<input
							id="price"
							name="price"
							type="number"
							step="0.01"
							min="0"
							required
							value={form?.price ?? ''}
							class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="category" class="block text-sm font-medium text-brand-dark">Category</label>
						<select
							id="category"
							name="category"
							required
							class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
						>
							<option value="">Select Category</option>
							{#each categories as cat}
								<option value={cat.value} selected={form?.category === cat.value}
									>{cat.label}</option
								>
							{/each}
						</select>
					</div>
				</div>

				<div>
					<label for="stock_quantity" class="block text-sm font-medium text-brand-dark"
						>Stock Quantity <span class="font-normal text-brand-mid-text">(optional)</span></label
					>
					<input
						id="stock_quantity"
						name="stock_quantity"
						type="number"
						step="1"
						min="0"
						placeholder="Leave blank for a single one-of-a-kind item"
						value={anyForm?.stock_quantity ?? ''}
						class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
					/>
					<p class="mt-1 text-xs text-brand-mid-text">
						Set this if you have multiple identical units. Leave blank for a unique piece — it'll
						just flip to "Sold" when purchased.
					</p>
				</div>

				<div>
					<label for="description" class="block text-sm font-medium text-brand-dark"
						>Description</label
					>
					<textarea
						id="description"
						name="description"
						rows="3"
						class="mt-1 block min-h-11 w-full rounded-[var(--radius-md)] border border-brand-mid px-3 py-2 text-base focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
						>{form?.description ?? ''}</textarea
					>
				</div>
			</div>
		</div>

		<!-- Dimensions -->
		<div class="rounded-[var(--radius-xl)] bg-white p-6 ring-1 ring-brand-light">
			<h2 class="mb-4 text-sm font-bold text-brand-dark">
				Dimensions <span class="font-normal text-brand-mid-text normal-case">(optional)</span>
			</h2>
			<div class="grid grid-cols-2 gap-4 sm:grid-cols-4">
				<div>
					<label for="dim_width" class="mb-1 block text-xs text-brand-mid-text">Width</label>
					<input
						id="dim_width"
						name="dim_width"
						type="number"
						step="0.1"
						min="0"
						class="block w-full rounded-md border border-brand-light px-2 py-1.5 shadow-sm focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
					/>
				</div>
				<div>
					<label for="dim_height" class="mb-1 block text-xs text-brand-mid-text">Height</label>
					<input
						id="dim_height"
						name="dim_height"
						type="number"
						step="0.1"
						min="0"
						class="block w-full rounded-md border border-brand-light px-2 py-1.5 shadow-sm focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
					/>
				</div>
				<div>
					<label for="dim_depth" class="mb-1 block text-xs text-brand-mid-text">Depth</label>
					<input
						id="dim_depth"
						name="dim_depth"
						type="number"
						step="0.1"
						min="0"
						class="block w-full rounded-md border border-brand-light px-2 py-1.5 shadow-sm focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
					/>
				</div>
				<div>
					<label for="dim_unit" class="mb-1 block text-xs text-brand-mid-text">Unit</label>
					<select
						id="dim_unit"
						name="dim_unit"
						class="block w-full rounded-md border border-brand-light px-2 py-1.5 shadow-sm focus:border-brand-action focus:ring-brand-action focus:outline-none sm:text-sm"
					>
						<option value="in">inches</option>
						<option value="cm">cm</option>
						<option value="ft">feet</option>
					</select>
				</div>
			</div>
		</div>

		<!-- Colors -->
		<div class="rounded-[var(--radius-xl)] bg-white p-6 ring-1 ring-brand-light">
			<h2 class="mb-4 text-sm font-bold text-brand-dark">
				Colors <span class="font-normal text-brand-mid-text normal-case">(optional)</span>
			</h2>
			<ColorPicker bind:colors />
		</div>

		<!-- Images -->
		<div class="rounded-[var(--radius-xl)] bg-white p-6 ring-1 ring-brand-light">
			<h2 class="mb-4 text-sm font-bold text-brand-dark">Product Photos</h2>
			<ImageManager bind:items={imageItems} />
		</div>

		<button
			type="submit"
			disabled={submitting}
			class="min-h-11 w-full rounded-md bg-brand-action px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-action-hover disabled:cursor-not-allowed disabled:opacity-50"
		>
			{submitting ? 'Saving...' : 'Save Product'}
		</button>
	</form>
</div>
