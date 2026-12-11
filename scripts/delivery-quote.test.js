// Run with: npm test (Node's built-in runner; mocks only, no Stripe/Supabase/network)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { getDeliveryQuote, getFulfillmentShipping } from '../src/lib/server/deliveryQuote.js';
import { handleShippingQuote } from '../src/lib/server/deliveryQuoteHandler.js';
import { DELIVERY_TIERS } from '../src/lib/constants/delivery.js';

const real = createRequire(import.meta.url)('us-zips');
const realLoader = async () => real;

// A tiny fake table with a store at (0,0) so distances are easy to reason about.
// 1 degree of latitude is about 69.09 miles.
const fake = {
	47904: { latitude: 0, longitude: 0 },
	11111: { latitude: 0.05, longitude: 0 }, // ~3.5 mi
	22222: { latitude: 0.2, longitude: 0 }, // ~13.8 mi
	33333: { latitude: 0.45, longitude: 0 }, // ~31.1 mi
	44444: { latitude: 0.65, longitude: 0 }, // ~44.9 mi
	55555: { latitude: 1, longitude: 0 }, // ~69 mi
	66666: { latitude: 10, longitude: 0 }, // ~691 mi, outside the area
	// Distances chosen with the same haversine so they round to exactly 100.0 / 100.1
	77777: { latitude: 100 / 69.09322, longitude: 0 },
	88888: { latitude: 100.1 / 69.09322, longitude: 0 }
};
const fakeLoader = async () => fake;

test('tiers map to the sign prices through the shared function', async () => {
	const expect = { 11111: 80, 22222: 90, 33333: 100, 44444: 140, 55555: 199 };
	for (const [zip, fee] of Object.entries(expect)) {
		const q = await getDeliveryQuote(zip, fakeLoader);
		assert.equal(q.ok, true, zip);
		assert.equal(q.fee, fee, zip);
	}
	assert.deepEqual(
		DELIVERY_TIERS.map((t) => t.price),
		[80, 90, 100, 140, 199]
	);
});

test('ZIP+4 is accepted and reduced to 5 digits; spaces are trimmed', async () => {
	const q = await getDeliveryQuote('22222-1234', fakeLoader);
	assert.equal(q.ok && q.zip, '22222');
	assert.equal(q.ok && q.fee, 90);
	assert.equal((await getDeliveryQuote(' 22222 ', fakeLoader)).ok, true);
});

test('invalid input fails closed, never $0', async () => {
	for (const bad of ['', '4790', 'abcde', null, undefined, '1234567', '22222-12']) {
		const q = await getDeliveryQuote(bad, fakeLoader);
		assert.equal(q.ok, false, String(bad));
		assert.equal(q.reason, 'invalid');
		assert.ok(!('fee' in q));
	}
});

test('unknown ZIP and too-far ZIP fail closed with a call-the-store message', async () => {
	const unknown = await getDeliveryQuote('00000', fakeLoader);
	assert.equal(unknown.ok, false);
	assert.equal(unknown.reason, 'unknown');
	assert.match(unknown.error, /\(765\) 977-2492/);
	const far = await getDeliveryQuote('66666', fakeLoader);
	assert.equal(far.ok, false);
	assert.equal(far.reason, 'too_far');
	assert.match(far.error, /outside our delivery area/);
	assert.match(far.error, /\(765\) 977-2492/);
});

test('a failing ZIP table fails closed', async () => {
	const q = await getDeliveryQuote('22222', async () => {
		throw new Error('boom');
	});
	assert.equal(q.ok, false);
});

test('checkout shipping decision: pickup has no shipping line, ship uses the quote', async () => {
	assert.deepEqual(await getFulfillmentShipping('pickup', 'garbage', fakeLoader), {
		ok: true,
		shipping: null
	});
	const ship = await getFulfillmentShipping('ship', '33333-0001', fakeLoader);
	assert.deepEqual(ship, {
		ok: true,
		shipping: { fee: 100, label: 'Delivery (20–40 miles)', zip: '33333' }
	});
	const bad = await getFulfillmentShipping('ship', '00000', fakeLoader);
	assert.equal(bad.ok, false);
});

test('boundaries with the real ZIP data: store ZIP is $80, nearby ZIPs are the first tier', async () => {
	assert.equal((await getDeliveryQuote('47904', realLoader)).fee, 80);
	assert.equal((await getDeliveryQuote('47901', realLoader)).fee, 80);
	assert.equal((await getDeliveryQuote('47906', realLoader)).fee, 80);
});

test('quote endpoint logic (mocked, no network)', async () => {
	assert.deepEqual(await handleShippingQuote({}, fakeLoader), {
		status: 400,
		body: { error: 'ZIP code is required.' }
	});
	assert.equal((await handleShippingQuote({ zip: '4790' }, fakeLoader)).status, 400);
	assert.equal((await handleShippingQuote({ zip: '00000' }, fakeLoader)).status, 400);
	const ok = await handleShippingQuote({ zip: '22222-9999', fee: 0, total: 0 }, fakeLoader);
	assert.equal(ok.status, 200);
	assert.equal(ok.body.fee, 90); // a client-sent fee/total is ignored
	assert.equal(ok.body.label, 'Delivery (10–20 miles)');
});

test('100-mile limit is inclusive after 0.1-mile rounding', async () => {
	const at = await getDeliveryQuote('77777', fakeLoader);
	assert.equal(at.ok, true);
	assert.equal(at.miles, 100);
	assert.equal(at.fee, 199);
	const over = await getDeliveryQuote('88888', fakeLoader);
	assert.equal(over.ok, false);
	assert.equal(over.reason, 'too_far');
	assert.equal((await handleShippingQuote({ zip: '88888' }, fakeLoader)).status, 400);
});

test('real data: Chicago is outside the delivery area, Indianapolis is $199', async () => {
	const chi = await getDeliveryQuote('60601', realLoader);
	assert.equal(chi.ok, false);
	assert.equal(chi.reason, 'too_far');
	assert.equal((await getDeliveryQuote('46204', realLoader)).fee, 199);
});
