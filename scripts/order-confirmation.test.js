// Run with: npm test. Mocks only: nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderOrderConfirmationEmail } from '../src/lib/server/orderConfirmationEmail.js';
import { sendOrderConfirmation } from '../src/lib/server/orderConfirmation.js';

const june = new Date('2026-06-10T16:00:00Z');

/** @param {any} [overrides] */
const pickupOrder = (overrides) => ({
	id: '4cfdb9ba-c370-48a7-8c27-fd42eafc8e92',
	stripe_session_id: 'cs_1',
	customer_email: 'buyer@example.com',
	fulfillment_method: 'pickup',
	shipping_fee: null,
	items: [{ name: '<b>Sofa</b> & chair', color: '#000000', quantity: 2, price: 499.99 }],
	shipping_address: { phone: '+17655550100', sales_tax: 70 },
	...overrides
});
const pickupTotal = 106998;

/** @param {any} order */
function fakeDb(order) {
	const state = { order, updates: 0 };
	const db = {
		from() {
			/** @type {any} */
			let patch = null;
			/** @type {any} */
			const q = {
				select: () => q,
				/** @param {any} p */
				update(p) {
					patch = p;
					return q;
				},
				eq() {
					if (!patch) return q;
					state.updates++;
					Object.assign(state.order, patch);
					return Promise.resolve({ error: null });
				},
				maybeSingle: async () => ({ data: structuredClone(state.order), error: null })
			};
			return q;
		}
	};
	return { db, state };
}

const session = { id: 'cs_1', amount_total: pickupTotal };

test('pickup email: number, prices, tax, total, address, escaping', () => {
	const { subject, html, text } = renderOrderConfirmationEmail({
		order: pickupOrder(),
		totalCents: pickupTotal,
		now: june
	});
	assert.match(subject, /4CFDB9BA/);
	assert.ok(html.includes('&lt;b&gt;Sofa&lt;/b&gt; &amp; chair'));
	assert.ok(!html.includes('<b>'));
	assert.ok(html.includes('Black · Quantity: 2'));
	for (const body of [html, text]) {
		assert.ok(body.includes('$999.98'));
		assert.ok(body.includes('$70.00'));
		assert.ok(body.includes('$1,069.98'));
		assert.ok(body.includes('1355 Sagamore Pkwy N'));
		assert.ok(body.includes('photo ID'));
		assert.ok(!body.includes('drop-off'));
		assert.ok(!body.includes('Holiday hours'));
	}
});

test('delivery email: fee, address and scheduling, no pickup steps', () => {
	const { html, text } = renderOrderConfirmationEmail({
		order: pickupOrder({
			fulfillment_method: 'ship',
			shipping_fee: 80,
			shipping_address: {
				name: 'Pat <Doe>',
				address: {
					line1: '1 Main St',
					line2: null,
					city: 'Lafayette',
					state: 'IN',
					postal_code: '47901'
				}
			}
		}),
		totalCents: 107998,
		now: june
	});
	assert.ok(html.includes('Pat &lt;Doe&gt;<br>1 Main St<br>Lafayette, IN 47901'));
	for (const body of [html, text]) {
		assert.ok(body.includes('$80.00'));
		assert.ok(body.includes('drop-off'));
		assert.ok(!body.includes('photo ID'));
	}
});

test('when the rows do not add up to the charge, only the total is shown', () => {
	const { html, text } = renderOrderConfirmationEmail({
		order: pickupOrder(),
		totalCents: 90000,
		now: june
	});
	for (const body of [html, text]) {
		assert.ok(body.includes('$900.00'));
		assert.ok(!body.includes('$999.98'));
		assert.ok(!body.includes('Sales tax'));
	}
});

test('sends once to the customer and records it, keeping the other details', async () => {
	const { db, state } = fakeDb(pickupOrder());
	/** @type {any[]} */
	const sent = [];
	const result = await sendOrderConfirmation({
		db,
		session,
		now: june,
		ownMailbox: true,
		send: async (email) => {
			sent.push(email);
			state.order.shipping_address.completed_at = 'later';
		}
	});
	assert.equal(result, 'sent');
	assert.equal(sent.length, 1);
	assert.equal(sent[0].to, 'buyer@example.com');
	assert.doesNotMatch(sent[0].text, /aren't read/);
	assert.deepEqual(state.order.shipping_address, {
		phone: '+17655550100',
		sales_tax: 70,
		completed_at: 'later',
		confirmation_sent_at: june.toISOString()
	});
});

test('a failed send is logged without the address and records nothing', async (t) => {
	const log = t.mock.method(console, 'error', () => {});
	const { db, state } = fakeDb(pickupOrder());
	const result = await sendOrderConfirmation({
		db,
		session,
		send: async () => {
			throw new Error('rejected buyer@example.com');
		}
	});
	assert.equal(result, 'send_failed');
	assert.equal(state.updates, 0);
	assert.doesNotMatch(JSON.stringify(log.mock.calls[0].arguments), /buyer@/);
});

test('nothing is sent without email settings, an address or an order', async (t) => {
	t.mock.method(console, 'error', () => {});
	t.mock.method(console, 'warn', () => {});
	const send = async () => assert.fail('should not send');
	const run = (/** @type {any} */ order, /** @type {any} */ s) =>
		sendOrderConfirmation({ db: fakeDb(order).db, session, send: s });
	assert.equal(await run(pickupOrder(), null), 'not_set_up');
	assert.equal(await run(pickupOrder({ customer_email: 'unknown' }), send), 'no_email');
	assert.equal(await run(null, send), 'order_not_found');
});
