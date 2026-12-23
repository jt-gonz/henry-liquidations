// Run with: npm test. Mocks only: no Stripe, Supabase, email or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isAdminUser, parseAdminEmails } from '../src/lib/server/auth.js';
import { jsonLd } from '../src/lib/utils/jsonLd.js';
import { formatDescriptionHtml } from '../src/lib/utils/description.js';
import { computePieceDemand, checkCartStock } from '../src/lib/server/stock.js';
import { fulfillCheckoutSession, cartFromMetadata } from '../src/lib/server/fulfillOrder.js';

// ── Admin allowlist ─────────────────────────────────────────────
test('admin: any signed-in user is not enough', () => {
	assert.equal(isAdminUser({ email: 'stranger@example.com' }, 'owner@example.com'), false);
	assert.equal(isAdminUser({ email: 'stranger@example.com' }, undefined), false);
	assert.equal(isAdminUser(null, 'owner@example.com'), false);
});

test('admin: email allowlist is trimmed and case-insensitive', () => {
	assert.equal(isAdminUser({ email: 'Owner@Example.com' }, ' a@b.com , owner@example.com '), true);
	assert.deepEqual([...parseAdminEmails(' A@b.com,, c@d.com ')], ['a@b.com', 'c@d.com']);
});

test('admin: app_metadata.role admin is accepted, user_metadata is not', () => {
	assert.equal(isAdminUser({ email: 'x@y.z', app_metadata: { role: 'admin' } }, ''), true);
	assert.equal(
		isAdminUser(/** @type {any} */ ({ email: 'x@y.z', user_metadata: { role: 'admin' } }), ''),
		false
	);
});

// ── HTML escaping ───────────────────────────────────────────────
test('jsonLd cannot close its <script> tag', () => {
	const out = jsonLd({ name: '</script><script>alert(1)</script>' });
	assert.ok(!out.includes('<'));
	assert.equal(JSON.parse(out).name, '</script><script>alert(1)</script>');
});

test('description: scripts and attributes are escaped, bold kept', () => {
	const out = formatDescriptionHtml(
		'<strong>Solid wood</strong><br><img src=x onerror=alert(1)><script>x</script>'
	);
	assert.ok(out.startsWith('<strong>Solid wood</strong>\n'));
	assert.ok(!/<img|<script/i.test(out));
	assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
	assert.equal(formatDescriptionHtml('<strong onclick="x">a</strong>').includes('<strong'), false);
});

test('description: keeps the " - " bullet line breaks', () => {
	assert.equal(formatDescriptionHtml('Includes - bed - mirror'), 'Includes\n- bed\n- mirror');
});

// ── Whole-cart stock check ──────────────────────────────────────
const bed = { id: 'bed', name: 'King Bed', stock_quantity: 1, in_stock: true };
const dresser = { id: 'dresser', name: 'Dresser', stock_quantity: 5, in_stock: true };
const bundle = {
	id: 'set',
	name: 'King Bed-Dresser',
	stock_quantity: null,
	in_stock: true,
	bundle_component_ids: ['bed', 'dresser']
};
const legacy = { id: 'old', name: 'Old Fridge', stock_quantity: null, in_stock: true };
/** @param {any[]} list */
const byId = (list) => new Map(list.map((p) => [p.id, p]));

test('stock: same item in two colours is counted together', () => {
	const r = checkCartStock(
		[
			{ id: 'bed', quantity: 1 },
			{ id: 'bed', quantity: 1 }
		],
		byId([bed]),
		new Map()
	);
	assert.deepEqual(r, { ok: false, productName: 'King Bed', available: 1 });
});

test('stock: a bundle plus its own piece cannot oversell the piece', () => {
	const r = checkCartStock(
		[
			{ id: 'set', quantity: 1 },
			{ id: 'bed', quantity: 1 }
		],
		byId([bundle, bed]),
		byId([bed, dresser])
	);
	assert.equal(r.ok, false);
});

test('stock: legacy one-of-a-kind items max out at 1', () => {
	assert.equal(checkCartStock([{ id: 'old', quantity: 2 }], byId([legacy]), new Map()).ok, false);
	assert.equal(checkCartStock([{ id: 'old', quantity: 1 }], byId([legacy]), new Map()).ok, true);
});

test('stock: a valid cart passes and demand expands bundles', () => {
	const cart = [
		{ id: 'set', quantity: 1 },
		{ id: 'dresser', quantity: 2 }
	];
	assert.deepEqual(checkCartStock(cart, byId([bundle, dresser]), byId([bed, dresser])), {
		ok: true
	});
	const { pieces } = computePieceDemand(cart, byId([bundle, dresser]));
	assert.deepEqual(Object.fromEntries(pieces), { bed: 1, dresser: 3 });
});

test('stock: missing component data fails closed', () => {
	assert.equal(checkCartStock([{ id: 'set', quantity: 1 }], byId([bundle]), new Map()).ok, false);
});

// ── Webhook fulfillment ─────────────────────────────────────────
/**
 * Minimal in-memory stand-in for the parts of the Supabase client the
 * webhook uses. `fail` forces an error on a given "table.operation".
 * @param {{ orders?: any[], pending?: any[], products?: any[], fail?: Record<string, any> }} seed
 */
function fakeDb(seed) {
	const tables = /** @type {Record<string, any[]>} */ ({
		orders: seed.orders ?? [],
		pending_checkout_items: seed.pending ?? [],
		products: seed.products ?? []
	});
	const fail = seed.fail ?? {};
	/** @type {{ fn: string, args: any }[]} */
	const rpcCalls = [];

	/** @param {string} table */
	function from(table) {
		let op = 'select';
		/** @type {any} */
		let payload = null;
		/** @type {((r: any) => boolean)[]} */
		const filters = [];
		const q = {
			select() {
				return q;
			},
			/** @param {string} c @param {any} v */
			eq(c, v) {
				filters.push((r) => r[c] === v);
				return q;
			},
			/** @param {string} c @param {any[]} v */
			in(c, v) {
				filters.push((r) => v.includes(r[c]));
				return q;
			},
			/** @param {string} c @param {any[]} v */
			overlaps(c, v) {
				filters.push((r) => (r[c] ?? []).some((/** @type {any} */ x) => v.includes(x)));
				return q;
			},
			limit() {
				return q;
			},
			/** @param {any} row */
			insert(row) {
				op = 'insert';
				payload = row;
				return q;
			},
			/** @param {any} patch */
			update(patch) {
				op = 'update';
				payload = patch;
				return q;
			},
			delete() {
				op = 'delete';
				return q;
			},
			async maybeSingle() {
				const r = await run();
				return { data: r.data?.[0] ?? null, error: r.error };
			},
			/** @param {(v: any) => any} res @param {(e: any) => any} rej */
			then(res, rej) {
				return run().then(res, rej);
			}
		};
		async function run() {
			const key = `${table}.${op}`;
			if (fail[key]) return { data: null, error: fail[key] };
			const rows = tables[table];
			const match = rows.filter((r) => filters.every((f) => f(r)));
			if (op === 'insert') {
				rows.push(payload);
				return { data: null, error: null };
			}
			if (op === 'update') {
				match.forEach((r) => Object.assign(r, payload));
				return { data: null, error: null };
			}
			if (op === 'delete') {
				tables[table] = rows.filter((r) => !match.includes(r));
				return { data: null, error: null };
			}
			return { data: match, error: null };
		}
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
				const p = tables.products.find((r) => r.id === args.p_product_id);
				if (p) p.stock_quantity -= args.p_qty;
				return { data: null, error: null };
			}
		})
	};
}

const paidSession = {
	id: 'cs_1',
	payment_status: 'paid',
	customer_details: { email: 'buyer@example.com' },
	metadata: { fulfillment_method: 'pickup' }
};

test('webhook: records the order once, even if delivered twice', async () => {
	const db = fakeDb({
		pending: [{ session_id: 'cs_1', items: [{ id: 'bed', quantity: 1, color: 'oak' }] }],
		products: [{ ...bed, price: 300 }]
	});
	const first = await fulfillCheckoutSession(paidSession, { db: db.client });
	const second = await fulfillCheckoutSession(paidSession, { db: db.client });
	assert.equal(first.result, 'recorded');
	assert.equal(second.result, 'duplicate');
	assert.equal(db.tables.orders.length, 1);
	assert.equal(db.rpcCalls.length, 1);
	assert.equal(db.tables.orders[0].items[0].color, 'oak');
	assert.equal(db.tables.pending_checkout_items.length, 0);
});

test('webhook: a failed order insert returns 500 and decrements nothing', async () => {
	const db = fakeDb({
		pending: [{ session_id: 'cs_1', items: [{ id: 'bed', quantity: 1 }] }],
		products: [{ ...bed, price: 300 }],
		fail: { 'orders.insert': { message: 'boom', code: 'XX000' } }
	});
	const r = await fulfillCheckoutSession(paidSession, { db: db.client });
	assert.equal(r.status, 500);
	assert.equal(db.rpcCalls.length, 0);
	assert.equal(db.tables.pending_checkout_items.length, 1, 'cart kept for the retry');
});

test('webhook: a concurrent duplicate (unique violation) is a no-op', async () => {
	const db = fakeDb({
		pending: [{ session_id: 'cs_1', items: [{ id: 'bed', quantity: 1 }] }],
		products: [{ ...bed, price: 300 }],
		fail: { 'orders.insert': { message: 'dup', code: '23505' } }
	});
	const r = await fulfillCheckoutSession(paidSession, { db: db.client });
	assert.deepEqual(r, { status: 200, result: 'duplicate' });
	assert.equal(db.rpcCalls.length, 0);
});

test('webhook: product lookup failure or a missing cart returns 500', async () => {
	const a = fakeDb({
		pending: [{ session_id: 'cs_1', items: [{ id: 'bed', quantity: 1 }] }],
		fail: { 'products.select': { message: 'down' } }
	});
	assert.equal((await fulfillCheckoutSession(paidSession, { db: a.client })).status, 500);
	const b = fakeDb({});
	assert.equal((await fulfillCheckoutSession(paidSession, { db: b.client })).status, 500);
	assert.equal(b.tables.orders.length, 0);
});

test('webhook: unpaid (delayed) sessions are not recorded yet', async () => {
	const db = fakeDb({ pending: [{ session_id: 'cs_1', items: [{ id: 'bed', quantity: 1 }] }] });
	const r = await fulfillCheckoutSession(
		{ ...paidSession, payment_status: 'unpaid' },
		{ db: db.client }
	);
	assert.equal(r.result, 'not_paid_yet');
	assert.equal(db.tables.orders.length, 0);
});

test('webhook: bundle purchase decrements pieces and refreshes bundle flags', async () => {
	const db = fakeDb({
		pending: [{ session_id: 'cs_1', items: [{ id: 'set', quantity: 1 }] }],
		products: [
			{ ...bundle, price: 900 },
			{ ...bed, price: 300 },
			{ ...dresser, price: 200 }
		]
	});
	await fulfillCheckoutSession(paidSession, { db: db.client });
	assert.deepEqual(db.rpcCalls.map((c) => c.args.p_product_id).sort(), ['bed', 'dresser']);
	assert.equal(db.tables.products.find((p) => p.id === 'set').in_stock, false);
});

test('webhook: metadata fallback parses both cart formats', () => {
	assert.deepEqual(cartFromMetadata({ product_ids: '[["a",2]]' }), [{ id: 'a', quantity: 2 }]);
	assert.deepEqual(cartFromMetadata({ product_ids: '[{"id":"b","quantity":1}]' }), [
		{ id: 'b', quantity: 1 }
	]);
	assert.deepEqual(cartFromMetadata({ product_ids: 'not json' }), []);
});
