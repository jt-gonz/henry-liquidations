import { json } from '@sveltejs/kit';
import Stripe from 'stripe';
import { STRIPE_SECRET_KEY } from '$env/static/private';
import { supabase, supabaseAdmin } from '$lib/server/supabase.js';
import { getColorName } from '$lib/constants/colors.js';
import { withComputedStock } from '$lib/server/stock.js';
import { getFulfillmentShipping } from '$lib/server/deliveryQuote.js';
import { validateCartItems } from '$lib/server/cartValidation.js';
import { computeSetup, setupStripeLines, setupMetadata } from '$lib/server/setupQuote.js';

const stripe = new Stripe(STRIPE_SECRET_KEY);

/**
 * POST /api/checkout
 *
 * Receives cart items from the frontend, validates prices against the
 * database (never trust client-side prices), and creates a Stripe
 * Checkout Session. Returns the session URL for redirect.
 *
 * Expected body: { items: [{ id, quantity, color?, setup? }], fulfillmentMethod,
 * zip?, floor? }. The client never sends prices, fees or totals; delivery and
 * setup charges are recomputed here from the code tables.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request, url }) {
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const checkedItems = validateCartItems(body?.items);
	if (!checkedItems.ok) {
		return json({ error: checkedItems.error }, { status: 400 });
	}
	const cartItems = checkedItems.items;

	const fulfillmentMethod = body?.fulfillmentMethod === 'ship' ? 'ship' : 'pickup';
	const zip = body?.zip;

	if (fulfillmentMethod === 'ship' && !zip) {
		return json({ error: 'A ZIP code is required for shipping.' }, { status: 400 });
	}

	// ── 1. Look up authentic prices from the database ────────────
	const productIds = cartItems.map((/** @type {{ id: string }} */ i) => i.id);

	const { data: rawProducts, error: dbError } = await supabase
		.from('products')
		.select(
			'id, name, price, in_stock, image_url, stock_quantity, bundle_component_ids, description, category, piece_type'
		)
		.in('id', productIds);

	if (dbError || !rawProducts) {
		console.error('Checkout DB error:', dbError?.message);
		return json({ error: 'Failed to verify products.' }, { status: 500 });
	}

	// Bundle-aware availability: a bundle's stored in_stock can lag behind
	// its components selling elsewhere, so recompute live rather than
	// trusting the column — this is the last check before charging a card.
	const products = await withComputedStock(supabase, rawProducts);

	// Build a lookup map
	const productMap = new Map(products.map((p) => [p.id, p]));

	// ── 2. Build Stripe line_items with verified prices ──────────
	/** @type {Stripe.Checkout.SessionCreateParams.LineItem[]} */
	const lineItems = [];

	for (const item of cartItems) {
		const product = productMap.get(item.id);

		if (!product) {
			return json({ error: `Product not found: ${item.id}` }, { status: 400 });
		}
		if (!product.in_stock) {
			return json({ error: `"${product.name}" is no longer available.` }, { status: 400 });
		}
		if (
			product.available_quantity !== null &&
			product.available_quantity !== undefined &&
			item.quantity > product.available_quantity
		) {
			return json(
				{
					error:
						product.available_quantity === 0
							? `"${product.name}" is no longer available.`
							: `Only ${product.available_quantity} of "${product.name}" left in stock.`
				},
				{ status: 400 }
			);
		}

		const unitAmount = Math.round(Number(product.price) * 100); // cents

		lineItems.push({
			price_data: {
				currency: 'usd',
				product_data: {
					name: product.name,
					...(product.image_url?.[0] ? { images: [product.image_url[0]] } : {}),
					...(item.color ? { description: `Color: ${getColorName(item.color)}` } : {})
				},
				unit_amount: unitAmount
			},
			quantity: item.quantity
		});
	}

	// ── 2b. Compute the shipping fee server-side (never trust the
	// client's earlier /api/shipping-quote response — same defensive
	// posture as the product prices above) ───────────────────────
	// Delivery fee comes ONLY from the shared code table via getDeliveryQuote
	// (distance from the store to the ZIP). Nothing the client sends about a
	// fee or total is read. An invalid, unknown or too-far ZIP fails closed
	// with a message; it is never charged $0 or a guessed tier.
	let shippingFee = null;
	let shippingLabel = null;
	let shippingZip = null;
	const fulfillmentShipping = await getFulfillmentShipping(fulfillmentMethod, zip);
	if (!fulfillmentShipping.ok) {
		return json({ error: fulfillmentShipping.error }, { status: 400 });
	}
	if (fulfillmentShipping.shipping) {
		shippingFee = fulfillmentShipping.shipping.fee;
		shippingLabel = fulfillmentShipping.shipping.label;
		shippingZip = fulfillmentShipping.shipping.zip; // normalized 5 digits (ZIP+4 reduced)

		lineItems.push({
			price_data: {
				currency: 'usd',
				product_data: { name: shippingLabel || 'Shipping' },
				unit_amount: Math.round(shippingFee * 100)
			},
			quantity: 1
		});
	}

	// ── 2c. Setup (optional, delivery orders only). The client only says which
	// lines opted in and the floor; eligibility, prices and piece counts come
	// from the product data and the code table. Fails closed with a 400.
	const setupResult = computeSetup({
		fulfillmentMethod,
		cartItems,
		productMap,
		floor: body?.floor
	});
	if (!setupResult.ok) {
		return json({ error: setupResult.error }, { status: 400 });
	}
	for (const l of setupStripeLines(setupResult.setup)) {
		lineItems.push({
			price_data: {
				currency: 'usd',
				product_data: { name: l.name },
				unit_amount: l.unitCents
			},
			quantity: l.quantity
		});
	}

	// ── 3. Create Stripe Checkout Session ────────────────────────
	try {
		const session = await stripe.checkout.sessions.create({
			mode: 'payment',
			line_items: lineItems,
			success_url: `${url.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
			cancel_url: `${url.origin}/checkout/cancel`,
			// Collect customer email on Stripe's hosted page
			customer_creation: 'if_required',
			// Phone is needed to schedule a delivery or reach a pickup customer
			// (the shipping policy promises a call). Stripe shows it as required.
			phone_number_collection: { enabled: true },
			...(fulfillmentMethod === 'ship'
				? { shipping_address_collection: { allowed_countries: ['US'] } }
				: {}),
			// Store product IDs + fulfillment info in metadata so the webhook can
			// reference them. Stripe caps each metadata value at 500 characters,
			// so this intentionally omits `color` (the webhook never reads it —
			// it's only used above for the Stripe line item's own description)
			// and uses a compact [id, quantity] tuple instead of a keyed object
			// to fit more items per cart before hitting that cap.
			metadata: {
				product_ids: JSON.stringify(
					cartItems.map((/** @type {{ id: string, quantity: number }} */ i) => [i.id, i.quantity])
				),
				fulfillment_method: fulfillmentMethod,
				...(fulfillmentMethod === 'ship'
					? { shipping_zip: shippingZip ?? '', shipping_fee: String(shippingFee) }
					: {}),
				// Setup selections for staff and the webhook (see setupMetadata)
				...setupMetadata(setupResult.setup)
			}
		});

		// Store the full cart (no size cap, unlike Stripe metadata above) so
		// the webhook can reconstruct the order without relying on metadata
		// at all. Best-effort: metadata.product_ids above still exists as a
		// fallback the webhook checks if this write fails or this row is
		// somehow missing by the time the webhook fires.
		const { error: pendingError } = await supabaseAdmin.from('pending_checkout_items').insert({
			session_id: session.id,
			items: cartItems.map((/** @type {{ id: string, quantity: number, color?: string }} */ i) => ({
				id: i.id,
				quantity: i.quantity,
				...(i.color ? { color: i.color } : {})
			}))
		});
		if (pendingError) {
			console.error('Failed to store pending checkout items:', pendingError.message);
		}

		return json({ url: session.url });
	} catch (err) {
		console.error('Stripe session creation failed:', err);
		return json({ error: 'Failed to create checkout session.' }, { status: 500 });
	}
}
