/**
 * Turn a paid Stripe Checkout Session into an order and a stock decrement.
 *
 * Stripe delivers webhook events at least once (duplicates and retries
 * happen), so this is idempotent: a session that already has an order is
 * skipped, and nothing is decremented unless this call is the one that
 * recorded the order.
 *
 * It also never swallows a failure that would lose a paid order: if the
 * cart can't be read or the order can't be inserted it returns a 5xx
 * status, so the route answers with an error and Stripe retries.
 *
 * Kept free of SvelteKit imports so it can be tested with a fake client.
 */
import { setupOrderItemsFromMetadata } from './setupQuote.js';
import { salesTaxCharged } from './salesTax.js';
import { computePieceDemand, refreshBundleStockFlags } from './stock.js';
import { checkDeliveryAddress } from './deliveryAddressCheck.js';

/** Postgres unique_violation: another delivery already recorded this order. */
const UNIQUE_VIOLATION = '23505';

/**
 * Parse the cart from the session's metadata (fallback when the
 * pending_checkout_items row is missing). Accepts the compact [id, qty]
 * tuples and the older {id, quantity} objects.
 * @param {Record<string, string>} metadata
 * @returns {{ id: string, quantity: number }[]}
 */
export function cartFromMetadata(metadata) {
	const raw = metadata?.product_ids;
	if (!raw) return [];
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed
			.map((/** @type {any} */ entry) =>
				Array.isArray(entry)
					? { id: entry[0], quantity: entry[1] }
					: { id: entry?.id, quantity: entry?.quantity }
			)
			.filter((i) => typeof i.id === 'string' && Number.isInteger(i.quantity) && i.quantity > 0);
	} catch {
		return [];
	}
}

/**
 * The shipping address, from whichever shape the endpoint's Stripe API
 * version uses (`collected_information.shipping_details` since
 * 2025-03-31.basil, `shipping_details` before that).
 * @param {any} session
 */
export function shippingAddressFrom(session) {
	return session?.collected_information?.shipping_details ?? session?.shipping_details ?? null;
}

/**
 * @param {any} session A Stripe Checkout Session.
 * @param {{ db: import('@supabase/supabase-js').SupabaseClient }} deps
 *   `db` must be a service-role client.
 * @returns {Promise<{ status: number, result: string }>}
 */
export async function fulfillCheckoutSession(session, { db: client }) {
	const db = /** @type {any} */ (client);

	// Delayed payment methods fire `completed` while still unpaid; the order
	// is recorded on `checkout.session.async_payment_succeeded` instead.
	if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
		return { status: 200, result: 'not_paid_yet' };
	}

	// ── 1. Skip sessions that already have an order (duplicate delivery) ──
	const { data: existing, error: existingError } = await db
		.from('orders')
		.select('id')
		.eq('stripe_session_id', session.id)
		.limit(1);
	if (existingError) {
		console.error('[webhook] Failed to check for an existing order:', existingError.message);
		return { status: 500, result: 'existing_check_failed' };
	}
	if (existing?.length > 0) {
		return { status: 200, result: 'duplicate' };
	}

	// ── 2. Load the cart stored at checkout time ──────────────────────────
	const metadata = session.metadata ?? {};

	const { data: pendingRow, error: pendingError } = await db
		.from('pending_checkout_items')
		.select('items')
		.eq('session_id', session.id)
		.maybeSingle();
	if (pendingError) {
		console.error('[webhook] Failed to read pending_checkout_items:', pendingError.message);
		return { status: 500, result: 'pending_read_failed' };
	}

	/** @type {{ id: string, quantity: number, color?: string }[]} */
	let cartItems = Array.isArray(pendingRow?.items) ? pendingRow.items : [];
	if (cartItems.length === 0) cartItems = cartFromMetadata(metadata);

	if (cartItems.length === 0) {
		// Never record a paid order as empty or "Unknown product". Failing
		// makes Stripe retry and shows up in the dashboard for follow-up.
		console.error(`[webhook] No cart found for paid session ${session.id}`);
		return { status: 500, result: 'cart_missing' };
	}

	// ── 3. Product details for the order record ───────────────────────────
	const { data: products, error: productsError } = await db
		.from('products')
		.select('id, name, price, stock_quantity, bundle_component_ids, in_stock')
		.in(
			'id',
			cartItems.map((i) => i.id)
		);
	if (productsError || !products) {
		console.error('[webhook] Failed to load products:', productsError?.message);
		return { status: 500, result: 'products_read_failed' };
	}
	/** @type {Map<string, any>} */
	const productsById = new Map(products.map((/** @type {any} */ p) => [p.id, p]));

	const orderItems = cartItems.map((item) => {
		const product = productsById.get(item.id);
		return {
			product_id: item.id,
			name: product?.name ?? 'Unknown product',
			price: Number(product?.price ?? 0),
			quantity: item.quantity,
			...(item.color ? { color: item.color } : {})
		};
	});

	// Setup add-ons are extra rows in `items` (product_id "setup:<id>"); they
	// are not used for stock decrements, which read cartItems.
	orderItems.push(
		...setupOrderItemsFromMetadata(
			metadata,
			new Map(products.map((/** @type {any} */ p) => [p.id, p.name]))
		)
	);

	// ── 4. Insert the order ───────────────────────────────────────────────
	const fulfillmentMethod = metadata.fulfillment_method === 'ship' ? 'ship' : 'pickup';
	// The delivery fee was priced from the cart ZIP before Stripe collected
	// the address. Compare the two and keep any mismatch on the order so
	// staff see it before scheduling. Stored inside the existing
	// shipping_address JSON (with the phone) so no migration is needed.
	// Pickup orders keep the phone too, so staff can call when it's ready.
	const customerPhone = session.customer_details?.phone ?? null;
	/** @type {any} */
	let shippingAddress = customerPhone ? { phone: customerPhone } : null;
	if (fulfillmentMethod === 'ship') {
		const shippingDetails = shippingAddressFrom(session);
		let deliveryMismatch = null;
		try {
			deliveryMismatch = await checkDeliveryAddress({
				quotedZip: metadata.shipping_zip,
				quotedFee: metadata.shipping_fee,
				shippingDetails
			});
		} catch (e) {
			console.error('[webhook] Delivery address check failed:', e);
		}
		if (deliveryMismatch) {
			console.warn('[webhook] delivery ZIP mismatch:', JSON.stringify(deliveryMismatch));
		}
		shippingAddress = {
			...(shippingDetails ?? {}),
			...(customerPhone ? { phone: customerPhone } : {}),
			...(deliveryMismatch ? { delivery_mismatch: deliveryMismatch } : {})
		};
	}

	// Kept out of `items`, which the sales reports sum as revenue. Stored in
	// this JSON (pickup orders too) so no migration is needed.
	const salesTax = salesTaxCharged(session);
	if (salesTax > 0) shippingAddress = { ...(shippingAddress ?? {}), sales_tax: salesTax };

	const { error: orderError } = await db.from('orders').insert({
		stripe_session_id: session.id,
		customer_email: session.customer_details?.email ?? session.customer_email ?? 'unknown',
		items: orderItems,
		payment_status: 'paid',
		fulfillment_method: metadata.fulfillment_method ?? null,
		shipping_zip: metadata.shipping_zip ?? null,
		shipping_fee: metadata.shipping_fee ? Number(metadata.shipping_fee) : null,
		shipping_address: shippingAddress
	});

	if (orderError) {
		if (orderError.code === UNIQUE_VIOLATION) {
			// A concurrent delivery won the race and already decremented.
			return { status: 200, result: 'duplicate' };
		}
		console.error('[webhook] Failed to record order:', orderError.message);
		return { status: 500, result: 'order_insert_failed' };
	}

	// ── 5. Decrement stock (bundle-aware). The order is recorded, so a
	// failure here is logged for staff rather than retried: a retry would
	// see the order and skip, and re-running decrements could double them.
	const { pieces, legacy } = computePieceDemand(cartItems, productsById);

	for (const [pieceId, qty] of pieces) {
		const { error } = await db.rpc('decrement_stock', { p_product_id: pieceId, p_qty: qty });
		if (error) {
			console.error(`[webhook] Failed to decrement stock for ${pieceId}:`, error.message);
		}
	}

	if (legacy.size > 0) {
		const { error } = await db
			.from('products')
			.update({ in_stock: false })
			.in('id', Array.from(legacy.keys()));
		if (error) console.error('[webhook] Failed to update legacy stock:', error.message);
	}

	await refreshBundleStockFlags(client, Array.from(pieces.keys()));

	// ── 6. Clean up the pending cart now that the order holds it ─────────
	if (pendingRow) {
		const { error } = await db.from('pending_checkout_items').delete().eq('session_id', session.id);
		if (error) console.error('[webhook] Failed to clean up pending cart:', error.message);
	}

	return { status: 200, result: 'recorded' };
}
