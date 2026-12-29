import test from 'node:test';
import assert from 'node:assert/strict';
import {
	cartVisitor,
	recordCart,
	recordCheckout,
	recordDeliveryFee,
	recordOrdered,
	summarizeCarts
} from '../src/lib/server/cartLog.js';

const WASHER = '11111111-1111-4111-8111-111111111111';
const STOVE = '22222222-2222-4222-8222-222222222222';
const DELETED = '33333333-3333-4333-8333-333333333333';

/** Just enough of the Supabase client for cartLog.js. */
function fakeDb(orders = []) {
	/** @type {Record<string, any[]>} */
	const tables = {
		cart_lines: [],
		products: [{ id: WASHER }, { id: STOVE }],
		orders
	};
	return {
		tables,
		from(/** @type {string} */ table) {
			/** @type {((row: any) => boolean)[]} */
			const filters = [];
			/** @type {any} */
			let patch = null;
			const matches = () => tables[table].filter((r) => filters.every((f) => f(r)));
			/** @type {any} */
			const query = {
				select: () => query,
				update: (/** @type {any} */ values) => ((patch = values), query),
				eq: (/** @type {string} */ c, /** @type {any} */ v) => (
					filters.push((r) => r[c] === v),
					query
				),
				is: (/** @type {string} */ c, /** @type {any} */ v) => (
					filters.push((r) => r[c] === v),
					query
				),
				in: (/** @type {string} */ c, /** @type {any[]} */ v) => (
					filters.push((r) => v.includes(r[c])),
					query
				),
				maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
				upsert: async (/** @type {any[]} */ rows) => {
					for (const row of rows) {
						const i = tables[table].findIndex(
							(r) => r.visitor_id === row.visitor_id && r.product_id === row.product_id
						);
						if (i >= 0) tables[table][i] = row;
						else tables[table].push(row);
					}
					return { data: null, error: null };
				},
				then: (/** @type {any} */ done) => {
					const data = matches();
					if (patch) for (const row of data) Object.assign(row, patch);
					return Promise.resolve({ data: data.map((r) => ({ ...r })), error: null }).then(done);
				}
			};
			return query;
		}
	};
}

const lineOf = (/** @type {any} */ db, /** @type {string} */ visitor, /** @type {string} */ id) =>
	db.tables.cart_lines.find(
		(/** @type {any} */ r) => r.visitor_id === visitor && r.product_id === id
	);

test('only real shoppers on the live site are recorded', () => {
	const event = (user = /** @type {unknown} */ (null), ua = 'Mozilla/5.0 iPhone', vid = 'v1') => ({
		cookies: { get: () => vid },
		locals: { user },
		request: new Request('https://x.test', { headers: { 'user-agent': ua } })
	});
	assert.equal(cartVisitor(event(), 'production'), 'v1');
	assert.equal(cartVisitor(event({ id: 'staff' }), 'production'), null);
	assert.equal(cartVisitor(event(null, 'Googlebot/2.1'), 'production'), null);
	assert.equal(cartVisitor(event(null, undefined, ''), 'production'), null);
	assert.equal(cartVisitor(event(), 'preview'), null);
	assert.equal(cartVisitor(event(), undefined), null);
});

test('the recorded cart follows the shopper: add, change, remove, add again', async () => {
	const db = fakeDb();
	await recordCart(db, 'v1', [
		{ id: WASHER, quantity: 1 },
		{ id: WASHER, quantity: 2 }, // the same product in another color
		{ id: DELETED, quantity: 1 },
		{ id: 'not-an-id', quantity: 1 }
	]);
	assert.equal(db.tables.cart_lines.length, 1);
	assert.equal(lineOf(db, 'v1', WASHER).quantity, 3);

	await recordDeliveryFee(db, 'v1', 100);
	const { added_at } = lineOf(db, 'v1', WASHER);
	await recordCart(db, 'v1', [
		{ id: WASHER, quantity: 1 },
		{ id: STOVE, quantity: 1 }
	]);
	assert.equal(lineOf(db, 'v1', WASHER).quantity, 1);
	assert.equal(lineOf(db, 'v1', WASHER).added_at, added_at);
	assert.equal(lineOf(db, 'v1', WASHER).delivery_fee, 100);

	await recordCart(db, 'v1', []);
	assert.ok(lineOf(db, 'v1', WASHER).removed_at);
	assert.ok(lineOf(db, 'v1', STOVE).removed_at);

	await recordCart(db, 'v1', [{ id: WASHER, quantity: 1 }]);
	assert.equal(lineOf(db, 'v1', WASHER).removed_at, null);
	assert.equal(lineOf(db, 'v1', WASHER).delivery_fee, null);
	assert.ok(lineOf(db, 'v1', STOVE).removed_at);
});

test("one shopper's changes never touch another's cart", async () => {
	const db = fakeDb();
	await recordCart(db, 'v1', [{ id: WASHER, quantity: 1 }]);
	await recordCart(db, 'v2', [{ id: WASHER, quantity: 1 }]);
	await recordCheckout(db, 'v2', [{ id: WASHER, quantity: 1 }]);
	await recordCart(db, 'v2', []);
	assert.equal(lineOf(db, 'v1', WASHER).removed_at, null);
	assert.equal(lineOf(db, 'v1', WASHER).checkout_at, null);
});

test('a paid order counts as bought even after the cart was emptied', async () => {
	const db = fakeDb([
		{ stripe_session_id: 'cs_1', items: [{ product_id: WASHER }, { product_id: `setup:${STOVE}` }] }
	]);
	await recordCheckout(db, 'v1', [
		{ id: WASHER, quantity: 1 },
		{ id: STOVE, quantity: 1 }
	]);
	assert.ok(lineOf(db, 'v1', WASHER).checkout_at);
	await recordCart(db, 'v1', []);
	await recordOrdered(db, { id: 'cs_1', metadata: { visitor_id: 'v1' } });
	assert.ok(lineOf(db, 'v1', WASHER).ordered_at);
	assert.equal(lineOf(db, 'v1', STOVE).ordered_at, null);
	// Orders from before this feature carry no visitor.
	await recordOrdered(db, { id: 'cs_1', metadata: {} });
});

test('the summary separates waiting, removed and bought', () => {
	const washer = {
		name: 'Washer',
		slug: 'w',
		price: '489.00',
		in_stock: true,
		image_url: ['a.jpg']
	};
	const stove = { name: 'Stove', slug: 's', price: 300, in_stock: true, image_url: null };
	const row = (/** @type {any} */ values) => ({
		visitor_id: 'v1',
		product_id: WASHER,
		quantity: 1,
		updated_at: '2026-12-28T12:00:00Z',
		delivery_fee: null,
		checkout_at: null,
		removed_at: null,
		ordered_at: null,
		products: washer,
		...values
	});
	const { products, carts } = summarizeCarts([
		row({ quantity: 2, delivery_fee: '100', checkout_at: 'x' }),
		row({ product_id: STOVE, products: stove }),
		row({ visitor_id: 'v2', removed_at: 'x' }),
		row({ visitor_id: 'v3', ordered_at: 'x', checkout_at: 'x', removed_at: 'x' }),
		row({ visitor_id: 'v3', product_id: DELETED, products: null })
	]);
	const { waiting, removed, bought, toPayment } = products.find((p) => p.id === WASHER);
	assert.deepEqual(
		{ waiting, removed, bought, toPayment },
		{ waiting: 1, removed: 1, bought: 1, toPayment: 1 }
	);
	assert.equal(carts.length, 1);
	assert.equal(carts[0].total, 1278);
	assert.equal(carts[0].deliveryFee, 100);
	assert.equal(carts[0].toPayment, true);
	assert.ok(!JSON.stringify(carts).includes('v1'));

	// A product everyone bought isn't a problem to show.
	assert.equal(summarizeCarts([row({ ordered_at: 'x' })]).products.length, 0);
});
