/**
 * Bundle-aware stock computation.
 *
 * A "piece" product tracks its own stock_quantity. A "bundle" product
 * (bundle_component_ids set) has no stock of its own — its availability
 * is always the minimum stock_quantity across its component pieces, so
 * selling a piece (standalone or as part of any bundle) instantly and
 * correctly affects every bundle that needs it, with nothing to keep in
 * sync by hand.
 *
 * Legacy products (stock_quantity is null, bundle_component_ids is null)
 * fall back to the original in_stock boolean with no numeric count.
 */

/**
 * @typedef {Object} StockAwareProduct
 * @property {string} id
 * @property {number|null} [stock_quantity]
 * @property {string[]|null} [bundle_component_ids]
 * @property {boolean} in_stock
 */

/**
 * @param {StockAwareProduct} product
 * @param {Map<string, StockAwareProduct>} [componentsById] Must contain every id in product.bundle_component_ids.
 * @returns {{ available: number|null, inStock: boolean }}
 */
export function computeAvailability(product, componentsById = new Map()) {
	if (product.bundle_component_ids && product.bundle_component_ids.length > 0) {
		let min = /** @type {number|null} */ (null);
		for (const id of product.bundle_component_ids) {
			const component = componentsById.get(id);
			const qty = component?.stock_quantity;
			if (qty === null || qty === undefined) {
				// A component with no tracked quantity can't confirm this
				// bundle is available — treat as unavailable rather than
				// risk overselling it.
				return { available: 0, inStock: false };
			}
			min = min === null ? qty : Math.min(min, qty);
		}
		return { available: min ?? 0, inStock: (min ?? 0) > 0 };
	}

	if (product.stock_quantity !== null && product.stock_quantity !== undefined) {
		return { available: product.stock_quantity, inStock: product.stock_quantity > 0 };
	}

	// Legacy single-unit item: no quantity tracked, trust the boolean.
	return { available: null, inStock: !!product.in_stock };
}

/**
 * Fetch every distinct component product referenced by a list of
 * products' bundle_component_ids, keyed by id — ready to pass into
 * computeAvailability.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabaseClient
 * @param {StockAwareProduct[]} products
 * @returns {Promise<Map<string, StockAwareProduct>>}
 */
export async function fetchComponentsById(supabaseClient, products) {
	const ids = new Set();
	for (const p of products) {
		for (const id of p.bundle_component_ids ?? []) ids.add(id);
	}
	if (ids.size === 0) return new Map();

	const { data, error } = await supabaseClient
		.from('products')
		.select('id, stock_quantity, bundle_component_ids, in_stock')
		.in('id', Array.from(ids));

	if (error || !data) return new Map();
	return new Map(data.map((row) => [row.id, row]));
}

/**
 * Convenience wrapper: fetch components for a list of products and
 * return the same products with `in_stock` recomputed live and a new
 * `available_quantity` (number of units left, or null for legacy
 * boolean-only items) — the only two fields the UI needs to care about.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabaseClient
 * @param {StockAwareProduct[]} products
 * @returns {Promise<any[]>}
 */
export async function withComputedStock(supabaseClient, products) {
	const componentsById = await fetchComponentsById(supabaseClient, products);
	return products.map((product) => {
		const { available, inStock } = computeAvailability(product, componentsById);
		return { ...product, available_quantity: available, in_stock: inStock };
	});
}

/**
 * Work out how many units of each stock-tracked piece a cart needs.
 *
 * Bundles expand into their component pieces, and lines for the same
 * product (e.g. one item in two colours) are added together, so a cart can
 * never ask for more of a piece than the sum of its lines. Checkout uses
 * this to validate stock; the Stripe webhook uses it to decrement.
 *
 * @param {{ id: string, quantity: number }[]} cartItems
 * @param {Map<string, StockAwareProduct>} productsById Every product in the cart.
 * @returns {{ pieces: Map<string, number>, legacy: Map<string, number> }}
 *   `pieces`: quantity per stock-tracked piece id.
 *   `legacy`: quantity per legacy (in_stock boolean only) product id.
 */
export function computePieceDemand(cartItems, productsById) {
	/** @type {Map<string, number>} */
	const pieces = new Map();
	/** @type {Map<string, number>} */
	const legacy = new Map();

	for (const item of cartItems) {
		const product = productsById.get(item.id);
		if (!product) continue;

		if (product.bundle_component_ids && product.bundle_component_ids.length > 0) {
			for (const componentId of product.bundle_component_ids) {
				pieces.set(componentId, (pieces.get(componentId) ?? 0) + item.quantity);
			}
		} else if (product.stock_quantity !== null && product.stock_quantity !== undefined) {
			pieces.set(product.id, (pieces.get(product.id) ?? 0) + item.quantity);
		} else {
			legacy.set(product.id, (legacy.get(product.id) ?? 0) + item.quantity);
		}
	}
	return { pieces, legacy };
}

/**
 * Check a whole cart against current stock, counting every piece across
 * all lines (see computePieceDemand). Legacy items without a numeric stock
 * count are one-of-a-kind, so at most 1 can be bought.
 *
 * @param {{ id: string, quantity: number }[]} cartItems
 * @param {Map<string, StockAwareProduct & { name?: string }>} productsById Every product in the cart.
 * @param {Map<string, StockAwareProduct>} componentsById Bundle components (fetchComponentsById).
 * @returns {{ ok: true } | { ok: false, productName: string, available: number }}
 */
export function checkCartStock(cartItems, productsById, componentsById) {
	const { pieces, legacy } = computePieceDemand(cartItems, productsById);

	/** @param {string} pieceId */
	const lineNameFor = (pieceId) => {
		for (const item of cartItems) {
			const p = productsById.get(item.id);
			if (!p) continue;
			if (p.id === pieceId || p.bundle_component_ids?.includes(pieceId)) {
				return /** @type {any} */ (p).name ?? 'an item in your cart';
			}
		}
		return 'an item in your cart';
	};

	for (const [pieceId, needed] of pieces) {
		const piece = productsById.get(pieceId) ?? componentsById.get(pieceId);
		const stock = piece?.stock_quantity ?? 0;
		if (needed > stock) {
			return { ok: false, productName: lineNameFor(pieceId), available: Math.max(0, stock) };
		}
	}

	for (const [id, needed] of legacy) {
		const product = productsById.get(id);
		const stock = product?.in_stock ? 1 : 0;
		if (needed > stock) {
			return { ok: false, productName: lineNameFor(id), available: stock };
		}
	}

	return { ok: true };
}

/**
 * Refresh the stored `in_stock` flag on every bundle built from the given
 * pieces, so the storefront's "in stock" filter (a plain column check)
 * doesn't lag behind a sale or a restock. The exact available count is
 * always recomputed live on read; this only keeps the flag in sync.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} client A service-role client.
 * @param {string[]} pieceIds
 * @returns {Promise<void>}
 */
export async function refreshBundleStockFlags(client, pieceIds) {
	if (pieceIds.length === 0) return;
	const db = /** @type {any} */ (client);

	const { data: bundles, error } = await db
		.from('products')
		.select('id, bundle_component_ids')
		.overlaps('bundle_component_ids', pieceIds);
	if (error) {
		console.error('[stock] Failed to load bundles to refresh:', error.message);
		return;
	}
	if (!bundles?.length) return;

	const componentIds = Array.from(
		new Set(bundles.flatMap((/** @type {any} */ b) => b.bundle_component_ids))
	);
	const { data: componentRows, error: componentError } = await db
		.from('products')
		.select('id, stock_quantity')
		.in('id', componentIds);
	if (componentError) {
		console.error('[stock] Failed to load bundle components:', componentError.message);
		return;
	}
	const stockById = new Map(
		(componentRows ?? []).map((/** @type {any} */ c) => [c.id, c.stock_quantity])
	);

	await Promise.all(
		bundles.map(async (/** @type {any} */ bundle) => {
			const available = Math.min(
				...bundle.bundle_component_ids.map((/** @type {string} */ id) => stockById.get(id) ?? 0)
			);
			const { error: updateError } = await db
				.from('products')
				.update({ in_stock: available > 0 })
				.eq('id', bundle.id);
			if (updateError) {
				console.error(`[stock] Failed to refresh bundle ${bundle.id}:`, updateError.message);
			}
		})
	);
}
