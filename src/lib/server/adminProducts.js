import { isAdminUser } from './auth.js';
import { refreshBundleStockFlags } from './stock.js';

/**
 * Admin product actions shared by the /admin inventory page and the
 * storefront admin controls (POST /api/admin/products/[id]).
 *
 * Every function takes the Supabase client as an argument so the logic
 * can be unit-tested with a mock (see scripts/admin-products.test.js).
 * Callers must pass the service-role client and must have already
 * checked that the caller is an admin: handleAdminProductRequest does
 * that check itself and is the only entry point the storefront uses.
 */

/** Largest single +/- step the storefront buttons are allowed to send. */
export const MAX_STOCK_STEP = 100;

/** Attempts at the compare-and-set stock update before giving up. */
const STOCK_UPDATE_ATTEMPTS = 3;

/**
 * Add `delta` to a piece's stock_quantity (never below 0), keeping
 * in_stock in step and refreshing bundles that contain the piece.
 *
 * The update only applies if stock_quantity still holds the value just
 * read, so a checkout or another admin changing stock at the same moment
 * can't be silently overwritten; on a clash it re-reads and retries.
 *
 * @param {any} db Service-role Supabase client.
 * @param {string} id
 * @param {number} delta
 * @returns {Promise<{ ok: true, product: { id: string, stock_quantity: number, in_stock: boolean } } | { ok: false, status: number, error: string }>}
 */
export async function adjustStock(db, id, delta) {
	for (let attempt = 0; attempt < STOCK_UPDATE_ATTEMPTS; attempt++) {
		const { data: current, error: readError } = await db
			.from('products')
			.select('id, stock_quantity, bundle_component_ids')
			.eq('id', id)
			.maybeSingle();

		if (readError) return { ok: false, status: 500, error: 'Failed to read product.' };
		if (!current) return { ok: false, status: 404, error: 'Product not found.' };
		if (current.bundle_component_ids?.length) {
			return {
				ok: false,
				status: 400,
				error: 'A bundle has no stock of its own. Change the stock of its pieces instead.'
			};
		}
		if (current.stock_quantity === null || current.stock_quantity === undefined) {
			return {
				ok: false,
				status: 400,
				error: 'This item has no stock count. Mark it sold out or in stock instead.'
			};
		}

		const next = Math.max(0, current.stock_quantity + delta);
		const { data: updated, error: updateError } = await db
			.from('products')
			.update({ stock_quantity: next, in_stock: next > 0 })
			.eq('id', id)
			.eq('stock_quantity', current.stock_quantity)
			.select('id, stock_quantity, in_stock');

		if (updateError) return { ok: false, status: 500, error: 'Failed to update stock.' };
		if (updated?.length) {
			await refreshBundleStockFlags(db, [id]);
			return { ok: true, product: updated[0] };
		}
		// Someone else changed the count between our read and write: retry.
	}
	return { ok: false, status: 409, error: 'Stock changed while saving. Please try again.' };
}

/**
 * Set in_stock directly, for items that don't track a quantity.
 *
 * @param {any} db Service-role Supabase client.
 * @param {string} id
 * @param {boolean} inStock
 * @returns {Promise<{ ok: true, product: { id: string, stock_quantity: number | null, in_stock: boolean } } | { ok: false, status: number, error: string }>}
 */
export async function setInStock(db, id, inStock) {
	const { data, error } = await db
		.from('products')
		.update({ in_stock: inStock })
		.eq('id', id)
		.is('stock_quantity', null)
		.is('bundle_component_ids', null)
		.select('id, stock_quantity, in_stock');

	if (error) return { ok: false, status: 500, error: 'Failed to update stock status.' };
	if (!data?.length) {
		return {
			ok: false,
			status: 400,
			error: 'Only items without a stock count can be marked sold out or in stock directly.'
		};
	}
	return { ok: true, product: data[0] };
}

/**
 * Remove photos from storage once no product uses them. The pieces and bundles
 * of a set share photo files, so deleting one of them must not take the photos
 * away from the others. Best-effort: when in doubt the files are kept.
 *
 * Call it after the product row has been changed or deleted.
 *
 * @param {any} db Service-role Supabase client.
 * @param {string[]} urls
 */
export async function removeUnusedImages(db, urls) {
	if (!Array.isArray(urls) || urls.length === 0) return;
	try {
		// Quoted by hand: supabase-js joins an array with bare commas, and some
		// photo names contain commas. A missed match here would delete a file
		// that is still in use.
		const list = urls.map((url) => `"${url.replace(/[\\"]/g, '\\$&')}"`).join(',');
		const { data, error } = await db
			.from('products')
			.select('image_url')
			.overlaps('image_url', `{${list}}`);
		if (error || !data) return;
		const used = new Set(data.flatMap((/** @type {any} */ p) => p.image_url ?? []));

		const marker = '/product-images/';
		const files = urls
			.filter((url) => url.includes(marker) && !used.has(url))
			.map((url) => url.slice(url.indexOf(marker) + marker.length));
		if (files.length > 0) await db.storage.from('product-images').remove(files);
	} catch (e) {
		console.error('Failed to delete images from storage:', e);
	}
}

/**
 * Delete a product and, best-effort, its images in storage.
 *
 * Image paths are read from the database rather than taken from the
 * request, so a caller can't make storage delete files that don't
 * belong to this product.
 *
 * @param {any} db Service-role Supabase client.
 * @param {string} id
 * @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>}
 */
export async function deleteProduct(db, id) {
	const { data: existing } = await db
		.from('products')
		.select('image_url')
		.eq('id', id)
		.maybeSingle();

	const { error } = await db.from('products').delete().eq('id', id);
	if (error) {
		console.error('Failed to delete product:', error.message);
		return { ok: false, status: 500, error: 'Failed to delete product.' };
	}

	await removeUnusedImages(db, existing?.image_url ?? []);

	return { ok: true };
}

/**
 * Logic of POST /api/admin/products/[id], separated from SvelteKit so it
 * can be unit-tested. The admin check happens here, on the server, for
 * every request: the storefront only hides the buttons from non-admins
 * as a convenience.
 *
 * Body: { action: 'adjust_stock', delta } | { action: 'set_in_stock', in_stock } | { action: 'delete' }
 *
 * @param {{
 *   user: any,
 *   adminEmails: string | undefined,
 *   db: any,
 *   id: string | undefined,
 *   body: unknown
 * }} input
 * @returns {Promise<{ status: number, body: Record<string, unknown> }>}
 */
export async function handleAdminProductRequest({ user, adminEmails, db, id, body }) {
	if (!isAdminUser(user, adminEmails)) {
		return { status: 403, body: { error: 'Admins only.' } };
	}
	if (!id) return { status: 400, body: { error: 'Product ID is required.' } };

	const b = /** @type {any} */ (body) ?? {};

	if (b.action === 'adjust_stock') {
		const delta = Number(b.delta);
		if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_STOCK_STEP) {
			return { status: 400, body: { error: 'Invalid stock change.' } };
		}
		const result = await adjustStock(db, id, delta);
		if (!result.ok) return { status: result.status, body: { error: result.error } };
		return { status: 200, body: { product: result.product } };
	}

	if (b.action === 'set_in_stock') {
		if (typeof b.in_stock !== 'boolean') {
			return { status: 400, body: { error: 'in_stock must be true or false.' } };
		}
		const result = await setInStock(db, id, b.in_stock);
		if (!result.ok) return { status: result.status, body: { error: result.error } };
		return { status: 200, body: { product: result.product } };
	}

	if (b.action === 'delete') {
		const result = await deleteProduct(db, id);
		if (!result.ok) return { status: result.status, body: { error: result.error } };
		return { status: 200, body: { deleted: id } };
	}

	return { status: 400, body: { error: 'Unknown action.' } };
}
