// Run with: npm test. Mocks only: no Stripe, Supabase or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { salesTaxCharged, pickupCustomerParams } from '../src/lib/server/salesTax.js';
import { fulfillCheckoutSession } from '../src/lib/server/fulfillOrder.js';

test('tax charged: dollars, or 0 when zero or missing', () => {
	assert.equal(salesTaxCharged({ total_details: { amount_tax: 0 } }), 0);
	assert.equal(salesTaxCharged({}), 0);
	assert.equal(salesTaxCharged({ total_details: { amount_tax: 2107 } }), 21.07);
});

test('pickup is taxed at the store address', () => {
	assert.deepEqual(pickupCustomerParams().shipping.address, {
		line1: '1355 Sagamore Pkwy N',
		city: 'Lafayette',
		state: 'IN',
		postal_code: '47904',
		country: 'US'
	});
});

/**
 * Minimal in-memory stand-in for the Supabase client, as in
 * security-checkout.test.js.
 * @param {{ pending: any[], products: any[] }} seed
 */
function fakeDb(seed) {
	const tables = /** @type {Record<string, any[]>} */ ({
		orders: [],
		pending_checkout_items: seed.pending,
		products: seed.products
	});
	/** @type {{ fn: string, args: any }[]} */
	const rpcCalls = [];

	/** @param {string} table */
	function from(table) {
		/** @type {any[]} */
		let rows = tables[table];
		const q = {
			select: () => q,
			/** @param {string} c @param {any} v */
			eq(c, v) {
				rows = rows.filter((r) => r[c] === v);
				return q;
			},
			/** @param {string} c @param {any[]} v */
			in(c, v) {
				rows = rows.filter((r) => v.includes(r[c]));
				return q;
			},
			overlaps() {
				rows = [];
				return q;
			},
			limit: () => q,
			/** @param {any} row */
			insert(row) {
				tables[table].push(row);
				return q;
			},
			delete: () => q,
			maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
			/** @param {(v: any) => any} res */
			then: (res) => Promise.resolve({ data: rows, error: null }).then(res)
		};
		return q;
	}

	return {
		tables,
		rpcCalls,
		client: /** @type {any} */ ({
			from,
			/** @param {string} fn @param {any} args */
			async rpc(fn, args) {
				rpcCalls.push({ fn, args });
				return { data: null, error: null };
			}
		})
	};
}

test('webhook: records the tax outside the items that reports count as revenue', async () => {
	const db = fakeDb({
		pending: [{ session_id: 'cs_1', items: [{ id: 'bed', quantity: 1 }] }],
		products: [{ id: 'bed', name: 'King Bed', price: 301, stock_quantity: 1, in_stock: true }]
	});
	const r = await fulfillCheckoutSession(
		{
			id: 'cs_1',
			payment_status: 'paid',
			customer_details: { email: 'buyer@example.com', phone: '+17655550100' },
			metadata: { fulfillment_method: 'pickup' },
			total_details: { amount_tax: 2107 }
		},
		{ db: db.client }
	);
	assert.equal(r.result, 'recorded');
	assert.deepEqual(db.tables.orders[0].shipping_address, {
		phone: '+17655550100',
		sales_tax: 21.07
	});
	assert.deepEqual(
		db.tables.orders[0].items.map((/** @type {any} */ i) => i.product_id),
		['bed']
	);
	assert.deepEqual(
		db.rpcCalls.map((c) => c.args.p_product_id),
		['bed']
	);
});
