// Run with: npm test. Mocks only: no Supabase, Resend or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPickupReadyEmail } from '../src/lib/server/pickupReadyEmail.js';
import { sendPickupReady } from '../src/lib/server/pickupReady.js';

const items = [{ name: 'Sofa', quantity: 2, price: 499 }];
const june = new Date('2026-06-10T16:00:00Z');

/** @param {any} [overrides] */
const paidPickup = (overrides) => ({
	id: 'o1',
	payment_status: 'paid',
	fulfillment_method: 'pickup',
	customer_email: 'buyer@example.com',
	items,
	shipping_address: { phone: '+17655550100', sales_tax: 34.93 },
	...overrides
});

/** @param {any} order @param {{ saveError?: boolean }} [opts] */
function fakeDb(order, { saveError = false } = {}) {
	const state = { order, updates: 0 };
	const db = {
		from() {
			/** @type {any} */
			let patch = null;
			const q = {
				select: () => q,
				eq: () => q,
				/** @param {any} p */
				update(p) {
					patch = p;
					return q;
				},
				async single() {
					if (!patch) {
						return state.order
							? { data: structuredClone(state.order), error: null }
							: { data: null, error: { message: 'no rows' } };
					}
					if (saveError) return { data: null, error: { message: 'write failed' } };
					state.updates++;
					Object.assign(state.order, patch);
					return { data: { id: state.order.id }, error: null };
				}
			};
			return q;
		}
	};
	return { db, state };
}

/** @param {any} db @param {any} [extra] */
async function run(db, extra) {
	/** @type {any[]} */
	const sent = [];
	const result = await sendPickupReady({
		db,
		orderId: 'o1',
		send: async (email) => sent.push(email),
		from: 'store@example.com',
		now: june,
		...extra
	});
	return { result, sent };
}

test('item names are escaped in the HTML and every item is listed', () => {
	const { html, text } = renderPickupReadyEmail({
		items: [
			{ name: '<b>"Sofa" & chair</b>', quantity: 1 },
			{ name: 'Lamp', quantity: 3 }
		],
		now: june
	});
	assert.ok(html.includes('&lt;b&gt;&quot;Sofa&quot; &amp; chair&lt;/b&gt;'));
	assert.ok(!html.includes('<b>'));
	assert.ok(html.includes('Lamp') && html.includes('Quantity: 3'));
	assert.ok(text.includes('- Lamp (quantity: 3)'));
});

test('content: address, phone, hours, no prices or em dashes', () => {
	const { html, text } = renderPickupReadyEmail({ items, now: june });
	for (const body of [html, text]) {
		assert.ok(body.includes('1355 Sagamore Pkwy N, Lafayette, IN 47904'));
		assert.ok(body.includes('(765) 977-2492'));
		assert.ok(body.includes('10 AM – 7 PM'));
		assert.ok(body.includes('photo ID'));
		assert.ok(!body.includes('Holiday hours'));
		assert.ok(!body.includes('499'));
		assert.ok(!body.includes('—'));
	}
});

test('holiday hours appear in season', () => {
	const { html, text } = renderPickupReadyEmail({ items, now: new Date('2026-12-23T17:00:00Z') });
	for (const body of [html, text]) {
		assert.ok(body.includes('Holiday hours'));
		assert.ok(body.includes('Christmas Eve, Thu, Dec 24: 10 AM – 3 PM'));
		assert.ok(body.includes('Christmas Day, Fri, Dec 25: Closed'));
	}
});

test('sends and records, keeping phone and sales tax', async () => {
	const { db, state } = fakeDb(paidPickup());
	const { result, sent } = await run(db);
	assert.equal(result.ok, true);
	assert.equal(sent.length, 1);
	assert.equal(sent[0].to, 'buyer@example.com');
	assert.ok(sent[0].text && sent[0].html && sent[0].subject);
	assert.deepEqual(state.order.shipping_address, {
		phone: '+17655550100',
		sales_tax: 34.93,
		pickup_ready_sent_at: june.toISOString()
	});
});

test('merge uses the value loaded after sending', async () => {
	const { db, state } = fakeDb(paidPickup({ shipping_address: null }));
	await run(db, {
		send: async () => {
			state.order.shipping_address = { phone: '1', sales_tax: 2 };
		}
	});
	assert.deepEqual(state.order.shipping_address, {
		phone: '1',
		sales_tax: 2,
		pickup_ready_sent_at: june.toISOString()
	});
});

test('refusals send nothing', async () => {
	/** @type {[any, number, any?][]} */
	const cases = [
		[null, 404],
		[paidPickup({ payment_status: 'pending' }), 400],
		[paidPickup({ fulfillment_method: 'ship' }), 400],
		[paidPickup({ customer_email: null }), 400],
		[paidPickup({ customer_email: 'unknown' }), 400],
		[paidPickup({ customer_email: 'nope' }), 400],
		[paidPickup(), 503, { from: '' }],
		[paidPickup({ shipping_address: { pickup_ready_sent_at: june.toISOString() } }), 409]
	];
	for (const [order, status, extra] of cases) {
		const { db, state } = fakeDb(order);
		const { result, sent } = await run(db, extra);
		assert.equal(result.ok, false);
		assert.equal(!result.ok && result.status, status);
		assert.equal(sent.length, 0);
		assert.equal(state.updates, 0);
	}
});

test('resend sends again when asked', async () => {
	const { db, state } = fakeDb(
		paidPickup({ shipping_address: { pickup_ready_sent_at: '2026-06-01T00:00:00.000Z' } })
	);
	const { result, sent } = await run(db, { resend: true });
	assert.equal(result.ok, true);
	assert.equal(sent.length, 1);
	assert.equal(state.order.shipping_address.pickup_ready_sent_at, june.toISOString());
});

test('a failed send records nothing', async () => {
	const { db, state } = fakeDb(paidPickup());
	await assert.rejects(
		run(db, {
			send: async () => {
				throw new Error('boom');
			}
		}),
		/boom/
	);
	assert.equal(state.updates, 0);
});

test('a failed record after sending returns a warning', async (t) => {
	t.mock.method(console, 'error', () => {});
	const { db } = fakeDb(paidPickup(), { saveError: true });
	const { result, sent } = await run(db);
	assert.equal(sent.length, 1);
	assert.equal(result.ok, true);
	assert.match((result.ok && result.warning) || '', /was sent/);
});

test('the version for a staff mailbox does not say replies go unread', () => {
	const items = [{ name: 'Sofa', quantity: 1 }];
	assert.match(renderPickupReadyEmail({ items }).text, /aren't read/);
	assert.doesNotMatch(renderPickupReadyEmail({ items, ownMailbox: true }).text, /aren't read/);
});

test('sendPickupReady passes ownMailbox to both versions of the email', async () => {
	const { db } = fakeDb(paidPickup());
	const { sent } = await run(db, { ownMailbox: true });
	assert.doesNotMatch(sent[0].html + sent[0].text, /aren't read/);
});
