import { fail } from '@sveltejs/kit';
import { supabase, supabaseAdmin } from '$lib/server/supabase.js';
import { computeAvailability, refreshBundleStockFlags } from '$lib/server/stock.js';
import { trackServerEvent } from '$lib/analytics.js';
import { adjustStock, deleteProduct } from '$lib/server/adminProducts.js';

/**
 * Load every product for the inventory view, with live bundle-aware
 * availability computed for each one. Loaded in a single pass (rather
 * than reusing withComputedStock's per-page component fetch) since here
 * we need every product in memory anyway to also show a bundle's
 * component names.
 *
 * @type {import('@sveltejs/kit').ServerLoad}
 */
export async function load() {
	// Category names as the owner wrote them; rows only store the raw value.
	const { data: categories } = await supabase.from('categories').select('value, label');
	const categoryLabels = Object.fromEntries(
		/** @type {any[]} */ (categories ?? []).map((c) => [c.value, c.label])
	);

	const { data, error } = await supabase
		.from('products')
		.select(
			'id, name, slug, price, category, image_url, in_stock, stock_quantity, bundle_component_ids, set_id, is_primary_listing, product_sets(slug, name)'
		)
		.order('name', { ascending: true });

	if (error) {
		console.error('Failed to load inventory:', error.message);
		return { products: [], categoryLabels, loadFailed: true };
	}

	const products = /** @type {any[]} */ (data ?? []);
	const byId = new Map(products.map((p) => [p.id, p]));

	const withAvailability = products.map((product) => {
		const { available, inStock } = computeAvailability(product, byId);
		const componentNames = (product.bundle_component_ids ?? [])
			.map((/** @type {string} */ id) => byId.get(id)?.name)
			.filter(Boolean);
		return {
			...product,
			available_quantity: available,
			in_stock: inStock,
			is_bundle: (product.bundle_component_ids?.length ?? 0) > 0,
			component_names: componentNames
		};
	});

	return { products: withAvailability, categoryLabels };
}

/** @type {import('@sveltejs/kit').Actions} */
export const actions = {
	/**
	 * Update a standalone piece's stock quantity. Bundles have nothing to
	 * update here — their availability is always derived from components.
	 */
	updateQuantity: async ({ request }) => {
		const form = await request.formData();
		const id = form.get('id')?.toString();
		const quantityRaw = form.get('quantity')?.toString() ?? '';

		if (!id) return fail(400, { error: 'Product ID is required.' });
		if (quantityRaw === '' || isNaN(Number(quantityRaw)) || Number(quantityRaw) < 0) {
			return fail(400, { error: 'Enter a valid quantity (0 or more).' });
		}

		const quantity = Math.floor(Number(quantityRaw));

		const { error } = await /** @type {any} */ (supabaseAdmin)
			.from('products')
			.update({ stock_quantity: quantity, in_stock: quantity > 0 })
			.eq('id', id);

		if (error) {
			console.error('Failed to update stock quantity:', error.message);
			return fail(500, { error: 'The count did not save. Please try again.' });
		}

		// Bundles that contain this piece follow its stock.
		await refreshBundleStockFlags(supabaseAdmin, [id]);

		trackServerEvent('inventory_quantity_updated', { product_id: id, quantity });

		return { updated: id };
	},

	/**
	 * The - and + buttons. Sends a change rather than a total, so a sale made
	 * since the page was opened isn't overwritten.
	 */
	adjustQuantity: async ({ request }) => {
		const form = await request.formData();
		const id = form.get('id')?.toString();
		const delta = Number(form.get('delta'));

		if (!id) return fail(400, { error: 'Product ID is required.' });
		if (delta !== 1 && delta !== -1) return fail(400, { error: 'Invalid stock change.' });

		const result = await adjustStock(supabaseAdmin, id, delta);
		if (!result.ok) return fail(result.status, { error: result.error });

		trackServerEvent('inventory_quantity_updated', {
			product_id: id,
			quantity: result.product.stock_quantity
		});

		return { updated: id };
	},

	/**
	 * Delete a product by ID.
	 */
	delete: async ({ request }) => {
		const form = await request.formData();
		const id = form.get('id')?.toString();

		if (!id) return fail(400, { error: 'Product ID is required.' });

		// Image paths are re-read server-side inside deleteProduct, never
		// taken from the form (see $lib/server/adminProducts.js).
		const result = await deleteProduct(supabaseAdmin, id);
		if (!result.ok) return fail(result.status, { error: result.error });

		trackServerEvent('product_deleted', { product_id: id });

		return { deleted: true };
	},

	/**
	 * Toggle in_stock directly for legacy items that don't track a
	 * quantity at all.
	 */
	toggleInStock: async ({ request }) => {
		const form = await request.formData();
		const id = form.get('id')?.toString();
		const inStock = form.get('in_stock')?.toString() === 'true';

		if (!id) return fail(400, { error: 'Product ID is required.' });

		const { error } = await /** @type {any} */ (supabaseAdmin)
			.from('products')
			.update({ in_stock: inStock })
			.eq('id', id);

		if (error) {
			console.error('Failed to toggle stock status:', error.message);
			return fail(500, { error: 'The change did not save. Please try again.' });
		}

		trackServerEvent('inventory_stock_toggled', { product_id: id, in_stock: inStock });

		return { updated: id };
	}
};
