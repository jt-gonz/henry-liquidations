import { isBotUserAgent } from './botDetection.js';

/**
 * Records what shoppers put in their carts, for the Carts page in the admin.
 *
 * The cart itself lives in the shopper's browser. This is a copy tied to the
 * anonymous `vid` cookie, used only for reporting: checkout never reads it, and
 * a failure here is logged and otherwise ignored.
 *
 * Functions take the database client as an argument so they can be unit tested.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The visitor whose cart should be recorded, or null to record nothing. Staff,
 * bots and test sites are left out so the report only shows real shoppers.
 * @param {{ cookies: { get(name: string): string | undefined }, locals: { user?: unknown }, request: Request }} event
 * @param {string | undefined} vercelEnv
 */
export function cartVisitor({ cookies, locals, request }, vercelEnv) {
	if (vercelEnv !== 'production' || locals.user) return null;
	if (isBotUserAgent(request.headers.get('user-agent') ?? '')) return null;
	return cookies.get('vid') || null;
}

/**
 * @param {string} what
 * @param {PromiseLike<{ data?: any, error: { message: string } | null }>} query
 */
async function run(what, query) {
	const { data, error } = await query;
	if (error) throw new Error(`${what}: ${error.message}`);
	return data;
}

/**
 * Makes the recorded cart match the shopper's cart.
 * @param {any} db Service-role Supabase client.
 * @param {string} visitorId
 * @param {{ id: string, quantity: number }[]} items
 */
export async function recordCart(db, visitorId, items) {
	// The same product in two colors is one row.
	/** @type {Map<string, number>} */
	const quantities = new Map();
	for (const { id, quantity } of items) {
		if (UUID.test(id)) quantities.set(id, (quantities.get(id) ?? 0) + quantity);
	}

	/** @type {any[]} */
	const existing = await run(
		'read cart',
		db.from('cart_lines').select('*').eq('visitor_id', visitorId)
	);
	const byProduct = new Map(existing.map((row) => [row.product_id, row]));
	const now = new Date().toISOString();

	const gone = existing
		.filter((r) => !r.removed_at && !r.ordered_at && !quantities.has(r.product_id))
		.map((r) => r.product_id);
	if (gone.length > 0) {
		await run(
			'mark removed',
			db
				.from('cart_lines')
				.update({ removed_at: now, updated_at: now })
				.eq('visitor_id', visitorId)
				.in('product_id', gone)
		);
	}

	if (quantities.size === 0) return;

	// An old cart can hold a product that has since been deleted.
	/** @type {{ id: string }[]} */
	const known = await run(
		'read products',
		db
			.from('products')
			.select('id')
			.in('id', [...quantities.keys()])
	);
	const rows = known.map(({ id }) => {
		const row = byProduct.get(id);
		// Added again after being removed or bought: start over.
		const current = row && !row.removed_at && !row.ordered_at ? row : null;
		return {
			visitor_id: visitorId,
			product_id: id,
			quantity: quantities.get(id),
			added_at: current?.added_at ?? now,
			updated_at: now,
			delivery_fee: current?.delivery_fee ?? null,
			checkout_at: current?.checkout_at ?? null,
			removed_at: null,
			ordered_at: null
		};
	});
	if (rows.length > 0) {
		await run(
			'save cart',
			db.from('cart_lines').upsert(rows, { onConflict: 'visitor_id,product_id' })
		);
	}
}

/**
 * Notes the delivery price a shopper was shown with items in their cart.
 * @param {any} db
 * @param {string} visitorId
 * @param {number} fee
 */
export async function recordDeliveryFee(db, visitorId, fee) {
	await run(
		'save delivery price',
		db
			.from('cart_lines')
			.update({ delivery_fee: fee, updated_at: new Date().toISOString() })
			.eq('visitor_id', visitorId)
			.is('removed_at', null)
			.is('ordered_at', null)
	);
}

/**
 * Notes that a shopper was sent to the payment page.
 * @param {any} db
 * @param {string} visitorId
 * @param {{ id: string, quantity: number }[]} items
 */
export async function recordCheckout(db, visitorId, items) {
	// The browser may not have reported the latest change yet.
	await recordCart(db, visitorId, items);
	const now = new Date().toISOString();
	await run(
		'save checkout',
		db
			.from('cart_lines')
			.update({ checkout_at: now, updated_at: now })
			.eq('visitor_id', visitorId)
			.is('removed_at', null)
			.is('ordered_at', null)
	);
}

/**
 * Marks the products of a paid order as bought.
 * @param {any} db
 * @param {{ id: string, metadata?: Record<string, string> | null }} session Stripe Checkout Session.
 */
export async function recordOrdered(db, session) {
	const visitorId = session.metadata?.visitor_id;
	if (!visitorId) return;
	const order = await run(
		'read order',
		db.from('orders').select('items').eq('stripe_session_id', session.id).maybeSingle()
	);
	// Setup add-ons are order rows too, with ids like "setup:<id>".
	const ids = (order?.items ?? [])
		.map((/** @type {any} */ i) => i.product_id)
		.filter((/** @type {unknown} */ id) => typeof id === 'string' && UUID.test(id));
	if (ids.length === 0) return;
	const now = new Date().toISOString();
	await run(
		'mark bought',
		db
			.from('cart_lines')
			.update({ ordered_at: now, updated_at: now })
			.eq('visitor_id', visitorId)
			.in('product_id', ids)
	);
}

/**
 * @typedef {{
 *   visitor_id: string, product_id: string, quantity: number, updated_at: string,
 *   delivery_fee: number | string | null, checkout_at: string | null,
 *   removed_at: string | null, ordered_at: string | null,
 *   products: { name: string, slug: string, price: number | string, in_stock: boolean, image_url: string[] | null } | null
 * }} CartRow
 */

/**
 * Turns recorded rows into the two lists on the Carts page: products added but
 * not bought, and each shopper's unfinished cart.
 * @param {CartRow[]} rows Newest change first.
 */
export function summarizeCarts(rows) {
	/** @type {Map<string, any>} */
	const products = new Map();
	/** @type {Map<string, any>} */
	const carts = new Map();

	for (const row of rows) {
		if (!row.products) continue;
		const { name, slug, in_stock: inStock, image_url: images } = row.products;
		const price = Number(row.products.price);

		let product = products.get(row.product_id);
		if (!product) {
			product = {
				id: row.product_id,
				name,
				slug,
				price,
				inStock,
				image: images?.[0] ?? null,
				waiting: 0,
				removed: 0,
				bought: 0,
				toPayment: 0,
				lastAt: row.updated_at
			};
			products.set(row.product_id, product);
		}
		if (row.ordered_at) {
			product.bought++;
			continue;
		}
		if (row.checkout_at) product.toPayment++;
		if (row.removed_at) {
			product.removed++;
			continue;
		}
		product.waiting++;

		let cart = carts.get(row.visitor_id);
		if (!cart) {
			cart = { items: [], total: 0, deliveryFee: null, toPayment: false, lastAt: row.updated_at };
			carts.set(row.visitor_id, cart);
		}
		cart.items.push({ id: row.product_id, name, slug, price, quantity: row.quantity });
		cart.total += price * row.quantity;
		if (row.delivery_fee !== null) cart.deliveryFee = Number(row.delivery_fee);
		if (row.checkout_at) cart.toPayment = true;
	}

	return {
		products: [...products.values()]
			.filter((p) => p.waiting + p.removed > 0)
			.sort((a, b) => b.waiting - a.waiting || b.removed - a.removed),
		// The visitor id stays out of the page: nothing there needs it.
		carts: [...carts.values()]
	};
}

/**
 * @param {any} db
 * @param {number} days
 */
export async function getCartReport(db, days) {
	try {
		const rows = await run(
			'read carts',
			db
				.from('cart_lines')
				.select('*, products(name, slug, price, in_stock, image_url)')
				.gte('updated_at', new Date(Date.now() - days * DAY_MS).toISOString())
				.order('updated_at', { ascending: false })
				.limit(1000)
		);
		return summarizeCarts(rows);
	} catch (e) {
		console.error('Failed to load carts:', e instanceof Error ? e.message : e);
		return null;
	}
}
