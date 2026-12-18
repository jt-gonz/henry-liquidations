import { json, text } from '@sveltejs/kit';
import Stripe from 'stripe';
import { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } from '$env/static/private';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { setupOrderItemsFromMetadata } from '$lib/server/setupQuote.js';
import { checkDeliveryAddress } from '$lib/server/deliveryAddressCheck.js';

const stripe = new Stripe(STRIPE_SECRET_KEY);

/**
 * POST /api/webhooks/stripe
 *
 * Listens for Stripe webhook events. On `checkout.session.completed`:
 * 1. Records the order in the Supabase `orders` table.
 * 2. Marks purchased products as out of stock.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	const body = await request.text();
	const signature = request.headers.get('stripe-signature');

	if (!signature) {
		return text('Missing stripe-signature header', { status: 400 });
	}

	// ── 1. Verify the webhook signature ─────────────────────────
	console.log(
		'[webhook] signature present, secret defined:',
		!!STRIPE_WEBHOOK_SECRET,
		'body length:',
		body.length
	);
	/** @type {Stripe.Event} */
	let event;
	try {
		event = stripe.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET);
	} catch (err) {
		console.error('Webhook signature verification failed:', /** @type {Error} */ (err).message);
		return text('Invalid signature', { status: 400 });
	}
	console.log('[webhook] verified event:', event.type);

	// ── 2. Handle the event ─────────────────────────────────────
	if (event.type === 'checkout.session.completed') {
		const session = /** @type {Stripe.Checkout.Session} */ (event.data.object);

		// Extract info
		const customerEmail = session.customer_details?.email ?? session.customer_email ?? 'unknown';
		const metadata = session.metadata ?? {};

		console.log('[webhook] session metadata:', JSON.stringify(metadata));

		/** @type {{ id: string, quantity: number }[]} */
		let cartItems = [];

		// ── Primary source: the full cart stored server-side at checkout
		// time (see /api/checkout). Unlike Stripe metadata, this has no
		// 500-char-per-value size cap, so it's never truncated for a large
		// cart. Metadata below is only a fallback for older in-flight
		// sessions or if this row is somehow missing.
		const { data: pendingRow, error: pendingError } = await supabaseAdmin
			.from('pending_checkout_items')
			.select('items')
			.eq('session_id', session.id)
			.maybeSingle();

		if (pendingError) {
			console.error('[webhook] Failed to read pending_checkout_items:', pendingError.message);
		} else if (pendingRow && /** @type {any[]} */ (pendingRow.items)?.length > 0) {
			cartItems = /** @type {{ id: string, quantity: number }[]} */ (pendingRow.items);
		}

		if (cartItems.length === 0) {
			try {
				const raw = metadata.product_ids;
				if (raw && raw.length > 0) {
					const parsed = JSON.parse(raw);
					// Current format is compact [id, quantity] tuples; still accept
					// the older {id, quantity, color?} object shape in case a
					// checkout session created before this change is still in flight.
					cartItems = parsed.map((/** @type {any} */ entry) =>
						Array.isArray(entry)
							? { id: entry[0], quantity: entry[1] }
							: { id: entry.id, quantity: entry.quantity }
					);
				}
			} catch (e) {
				console.error('Failed to parse product_ids metadata:', e);
			}
		}

		if (cartItems.length === 0) {
			console.warn('[webhook] No cart items found in metadata — falling back to Stripe line items');
			// Fallback: retrieve line items from Stripe directly
			try {
				const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100 });
				cartItems = lineItems.data.map((li) => ({
					id: li.price?.product?.toString() ?? 'unknown',
					quantity: li.quantity ?? 1
				}));
			} catch (e) {
				console.error('[webhook] Failed to retrieve line items:', e);
			}
		}

		// Fetch product details for the order record
		const productIds = cartItems.map((i) => i.id);
		const { data: products } = await /** @type {any} */ (supabaseAdmin)
			.from('products')
			.select('id, name, price, stock_quantity, bundle_component_ids, in_stock')
			.in('id', productIds);

		const orderItems = cartItems.map((item) => {
			const product = products?.find(
				(/** @type {{ id: string, name: string, price: number }} */ p) => p.id === item.id
			);
			return {
				product_id: item.id,
				name: product?.name ?? 'Unknown product',
				price: Number(product?.price ?? 0),
				quantity: item.quantity
			};
		});

		// Setup add-ons (chosen in the cart, delivery orders only) are recorded
		// as extra rows in the existing `items` JSON, so staff see exactly what
		// was bought and the admin order total (items + shipping_fee) matches
		// what Stripe charged. No database migration is needed. These rows
		// have product_id "setup:<id>" and are NOT used for stock decrements
		// (that loop reads cartItems, not orderItems).
		orderItems.push(
			...setupOrderItemsFromMetadata(
				metadata,
				new Map((products ?? []).map((/** @type {any} */ p) => [p.id, p.name]))
			)
		);

		console.log(
			'[webhook] inserting order with',
			orderItems.length,
			'items:',
			JSON.stringify(orderItems)
		);

		// ── 2a. Insert the order ────────────────────────────────
		const fulfillmentMethod = metadata.fulfillment_method === 'ship' ? 'ship' : 'pickup';
		const customerPhone = session.customer_details?.phone ?? null;

		// The delivery fee was priced from the cart ZIP before Stripe collected
		// the address. Compare the two and keep any mismatch on the order so
		// staff see it before scheduling. Stored inside the existing
		// shipping_address JSON (with the phone) so no migration is needed.
		/** @type {any} */
		let shippingAddress = null;
		if (fulfillmentMethod === 'ship') {
			const shippingDetails = session.collected_information?.shipping_details ?? null;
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

		const { error: orderError } = await supabaseAdmin.from('orders').insert(
			/** @type {any} */ ({
				stripe_session_id: session.id,
				customer_email: customerEmail,
				items: orderItems,
				payment_status: 'paid',
				fulfillment_method: metadata.fulfillment_method ?? null,
				shipping_zip: metadata.shipping_zip ?? null,
				shipping_fee: metadata.shipping_fee ? Number(metadata.shipping_fee) : null,
				shipping_address: shippingAddress
			})
		);

		if (orderError) {
			console.error('Failed to record order:', orderError.message);
		}

		// ── 2b. Decrement stock (bundle-aware) ──────────────────
		// A bundle (e.g. "King Bed-Dresser-Mirror") has no stock of its
		// own — buying one decrements each of its component pieces
		// instead, so a standalone "King Bed" listing and every bundle
		// that needs a king bed all stay correctly in sync automatically.
		/** @type {Map<string, number>} */
		const pieceDecrements = new Map();
		/** @type {string[]} */
		const legacyIds = [];

		for (const item of cartItems) {
			const product = products?.find((/** @type {any} */ p) => p.id === item.id);
			if (!product) continue;

			if (product.bundle_component_ids?.length > 0) {
				for (const componentId of product.bundle_component_ids) {
					pieceDecrements.set(componentId, (pieceDecrements.get(componentId) ?? 0) + item.quantity);
				}
			} else if (product.stock_quantity !== null && product.stock_quantity !== undefined) {
				pieceDecrements.set(product.id, (pieceDecrements.get(product.id) ?? 0) + item.quantity);
			} else {
				// Legacy single-unit listing: no quantity tracked at all.
				legacyIds.push(product.id);
			}
		}

		for (const [pieceId, qty] of pieceDecrements) {
			const { error: decrementError } = await /** @type {any} */ (supabaseAdmin).rpc(
				'decrement_stock',
				{ p_product_id: pieceId, p_qty: qty }
			);
			if (decrementError) {
				console.error(`Failed to decrement stock for ${pieceId}:`, decrementError.message);
			}
		}

		if (legacyIds.length > 0) {
			const { error: updateError } = await /** @type {any} */ (supabaseAdmin)
				.from('products')
				.update({ in_stock: false })
				.in('id', legacyIds);
			if (updateError) {
				console.error('Failed to update legacy stock:', updateError.message);
			}
		}

		// ── 2c. Refresh in_stock on any bundles built from the pieces
		// that just changed, so the storefront's "in stock" filter (a
		// plain SQL column check) doesn't lag behind reality. The exact
		// available count is always recomputed live on read regardless —
		// this just keeps the stored flag from going stale.
		if (pieceDecrements.size > 0) {
			const changedPieceIds = Array.from(pieceDecrements.keys());
			const { data: affectedBundles } = await /** @type {any} */ (supabaseAdmin)
				.from('products')
				.select('id, bundle_component_ids')
				.overlaps('bundle_component_ids', changedPieceIds);

			if (affectedBundles?.length > 0) {
				const allComponentIds = Array.from(
					new Set(affectedBundles.flatMap((/** @type {any} */ b) => b.bundle_component_ids))
				);
				const { data: componentRows } = await supabaseAdmin
					.from('products')
					.select('id, stock_quantity')
					.in('id', allComponentIds);
				const stockById = new Map(
					/** @type {any[]} */ (componentRows ?? []).map((c) => [c.id, c.stock_quantity])
				);

				for (const bundle of affectedBundles) {
					const available = Math.min(
						...bundle.bundle_component_ids.map((/** @type {string} */ id) => stockById.get(id) ?? 0)
					);
					await /** @type {any} */ (supabaseAdmin)
						.from('products')
						.update({ in_stock: available > 0 })
						.eq('id', bundle.id);
				}
			}
		}

		// Best-effort cleanup — the row has served its purpose once the
		// order is recorded, and leaving it around has no benefit.
		if (pendingRow) {
			const { error: cleanupError } = await supabaseAdmin
				.from('pending_checkout_items')
				.delete()
				.eq('session_id', session.id);
			if (cleanupError) {
				console.error(
					'[webhook] Failed to clean up pending_checkout_items row:',
					cleanupError.message
				);
			}
		}
	}

	return json({ received: true });
}
