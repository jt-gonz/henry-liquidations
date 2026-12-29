import { json } from '@sveltejs/kit';
import Stripe from 'stripe';
import { stripe } from '$lib/server/stripe.js';
import { supabase, supabaseAdmin } from '$lib/server/supabase.js';
import { getColorName } from '$lib/constants/colors.js';
import { computeAvailability, fetchComponentsById, checkCartStock } from '$lib/server/stock.js';
import { getFulfillmentShipping } from '$lib/server/deliveryQuote.js';
import { validateCartItems } from '$lib/server/cartValidation.js';
import { computeSetup, setupStripeLines, setupMetadata } from '$lib/server/setupQuote.js';
import { runAfterResponse } from '$lib/server/background.js';
import { cartVisitor, recordCheckout } from '$lib/server/cartLog.js';
import { TAX_CODES, pickupCustomerParams } from '$lib/server/salesTax.js';

/** Stripe's limit on a single metadata value. */
const STRIPE_METADATA_VALUE_MAX = 500;

/** How long a Checkout Session stays payable (Stripe minimum: 30 minutes). */
const CHECKOUT_SESSION_TTL_SECONDS = 30 * 60 + 60;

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
export async function POST(event) {
	const { request, url } = event;
	const visitorId = cartVisitor(event, process.env.VERCEL_ENV);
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
	const componentsById = await fetchComponentsById(supabase, rawProducts);
	const products = rawProducts.map((p) => {
		const { available, inStock } = computeAvailability(p, componentsById);
		return { ...p, available_quantity: available, in_stock: inStock };
	});

	// Build a lookup map
	const productMap = new Map(products.map((p) => [p.id, p]));

	// Whole-cart stock check: lines are added up per piece (bundles expand
	// into their components, the same item in two colours counts twice), so
	// a cart can't ask for more units than exist across its lines. Legacy
	// items without a stock count are one-of-a-kind (max 1).
	for (const item of cartItems) {
		if (!productMap.has(item.id)) {
			return json({ error: `Product not found: ${item.id}` }, { status: 400 });
		}
	}
	const stockCheck = checkCartStock(cartItems, productMap, componentsById);
	if (!stockCheck.ok) {
		return json(
			{
				error:
					stockCheck.available === 0
						? `"${stockCheck.productName}" is no longer available.`
						: `Only ${stockCheck.available} of "${stockCheck.productName}" left in stock. Please reduce the quantity in your cart.`
			},
			{ status: 400 }
		);
	}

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
					tax_code: TAX_CODES.goods,
					...(product.image_url?.[0] ? { images: [product.image_url[0]] } : {}),
					...(item.color ? { description: `Color: ${getColorName(item.color)}` } : {})
				},
				unit_amount: unitAmount,
				tax_behavior: 'exclusive'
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
				product_data: { name: shippingLabel || 'Shipping', tax_code: TAX_CODES.delivery },
				unit_amount: Math.round(shippingFee * 100),
				tax_behavior: 'exclusive'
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
				product_data: { name: l.name, tax_code: TAX_CODES.setup },
				unit_amount: l.unitCents,
				tax_behavior: 'exclusive'
			},
			quantity: l.quantity
		});
	}

	// ── 3. Create Stripe Checkout Session ────────────────────────
	// Compact cart copy for metadata, used only as a fallback by the webhook.
	// Stripe caps each metadata value at 500 characters (about 11 lines), so
	// it is left out for bigger carts, which then rely on the
	// pending_checkout_items row written below (required in that case).
	const compactCart = JSON.stringify(
		cartItems.map((/** @type {{ id: string, quantity: number }} */ i) => [i.id, i.quantity])
	);
	const cartFitsInMetadata = compactCart.length <= STRIPE_METADATA_VALUE_MAX;

	try {
		// A pickup sale happens at the store, so it is taxed there: Checkout
		// uses this customer's saved shipping address (see salesTax.js).
		const pickupCustomer =
			fulfillmentMethod === 'pickup' ? await stripe.customers.create(pickupCustomerParams()) : null;

		const session = await stripe.checkout.sessions.create({
			mode: 'payment',
			// Stock isn't reserved, so keep the window in which two shoppers can
			// pay for the same last unit short (Stripe's default is 24 hours;
			// 30 minutes is the minimum it allows).
			expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_SESSION_TTL_SECONDS,
			line_items: lineItems,
			success_url: `${url.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
			cancel_url: `${url.origin}/checkout/cancel`,
			automatic_tax: { enabled: true },
			// Phone is needed to schedule a delivery or reach a pickup customer
			// (the shipping policy promises a call). Stripe shows it as required.
			phone_number_collection: { enabled: true },
			// Email is collected on Stripe's hosted page either way. Stripe
			// rejects `customer_creation` alongside `customer`.
			...(pickupCustomer
				? { customer: pickupCustomer.id }
				: {
						customer_creation: 'if_required',
						shipping_address_collection: { allowed_countries: ['US'] }
					}),
			metadata: {
				...(cartFitsInMetadata ? { product_ids: compactCart } : {}),
				fulfillment_method: fulfillmentMethod,
				// Lets the Carts page mark these products as bought (see cartLog.js).
				...(visitorId ? { visitor_id: visitorId } : {}),
				...(fulfillmentMethod === 'ship'
					? { shipping_zip: shippingZip ?? '', shipping_fee: String(shippingFee) }
					: {}),
				// Setup selections for staff and the webhook (see setupMetadata)
				...setupMetadata(setupResult.setup)
			}
		});

		// Store the full cart (no size cap, unlike Stripe metadata) so the
		// webhook can reconstruct the order, colours included.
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
			if (!cartFitsInMetadata) {
				// No other copy of the cart exists, so the webhook couldn't
				// record this order. Cancel the session instead of letting the
				// customer pay.
				await stripe.checkout.sessions.expire(session.id).catch((/** @type {unknown} */ e) => {
					console.error('Failed to expire checkout session:', e);
				});
				return json({ error: 'Failed to create checkout session.' }, { status: 500 });
			}
		}

		if (visitorId) {
			runAfterResponse(recordCheckout(supabaseAdmin, visitorId, cartItems), 'record checkout');
		}

		return json({ url: session.url });
	} catch (err) {
		console.error('Stripe session creation failed:', err);
		return json({ error: 'Failed to create checkout session.' }, { status: 500 });
	}
}
