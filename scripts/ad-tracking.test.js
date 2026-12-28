import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAdTracker, isPhoneLinkClick, isPrivatePath } from '../src/lib/utils/adTracking.js';
import { getPurchaseSummary } from '../src/lib/server/purchaseSummary.js';

const ids = { googleId: 'AW-1', googlePurchaseLabel: 'lbl', metaPixelId: '99' };
const item = { id: 'p1', name: 'Dryer', price: 389.99, quantity: 2 };

function fakeWindow(navigator = {}) {
	/** @type {string[]} */
	const scripts = [];
	return {
		scripts,
		navigator,
		document: {
			createElement: () => ({}),
			head: { appendChild: (/** @type {any} */ el) => scripts.push(el.src) }
		}
	};
}
const googleCalls = (/** @type {any} */ w) => w.dataLayer.map((/** @type {any} */ a) => [...a]);
const metaCalls = (/** @type {any} */ w) => w.fbq.queue.map((/** @type {any} */ a) => [...a]);

test('nothing loads without ids', () => {
	const w = fakeWindow();
	const ads = createAdTracker({}, w);
	ads.pageView();
	ads.purchase({ id: 'x', value: 1, currency: 'USD' });
	assert.deepEqual(w.scripts, []);
});

test('nothing loads when the browser opts out', () => {
	const w = fakeWindow({ globalPrivacyControl: true });
	createAdTracker(ids, w).pageView();
	assert.deepEqual(w.scripts, []);
});

test('scripts load once and events carry the cart value', () => {
	const w = fakeWindow();
	const ads = createAdTracker(ids, w);
	ads.pageView();
	ads.addToCart(item);
	assert.equal(w.scripts.length, 2);
	assert.equal(googleCalls(w).at(-1)[2].value, 779.98);
	assert.equal(metaCalls(w).at(-1)[1], 'AddToCart');
	assert.equal(metaCalls(w).at(-1)[2].value, 779.98);
});

test('a purchase goes to the conversion label with an id for de-duplication', () => {
	const w = fakeWindow();
	createAdTracker(ids, w).purchase({ id: 'pi_1', value: 500, currency: 'USD' });
	const g = googleCalls(w).at(-1);
	assert.equal(g[1], 'conversion');
	assert.equal(g[2].send_to, 'AW-1/lbl');
	assert.equal(g[2].transaction_id, 'pi_1');
	assert.deepEqual(metaCalls(w).at(-1), [
		'track',
		'Purchase',
		{ value: 500, currency: 'USD' },
		{ eventID: 'pi_1' }
	]);
});

test('a phone tap goes to the call label, and only to Google', () => {
	const w = fakeWindow();
	const ads = createAdTracker({ ...ids, googleCallLabel: 'call' }, w);
	ads.pageView();
	const metaBefore = metaCalls(w).length;
	ads.phoneTap();
	assert.deepEqual(googleCalls(w).at(-1), ['event', 'conversion', { send_to: 'AW-1/call' }]);
	assert.equal(metaCalls(w).length, metaBefore);
});

test('a phone tap sends nothing without a call label or when the browser opts out', () => {
	const noLabel = fakeWindow();
	createAdTracker(ids, noLabel).phoneTap();
	assert.deepEqual(noLabel.scripts, []);
	const optedOut = fakeWindow({ globalPrivacyControl: true });
	createAdTracker({ ...ids, googleCallLabel: 'call' }, optedOut).phoneTap();
	assert.deepEqual(optedOut.scripts, []);
});

test('only clicks inside a phone link count as phone taps', () => {
	const inside = (/** @type {string | null} */ match) => ({
		target: { closest: (/** @type {string} */ s) => (s === match ? {} : null) }
	});
	assert.equal(isPhoneLinkClick(inside('a[href^="tel:"]')), true);
	assert.equal(isPhoneLinkClick(inside(null)), false);
	assert.equal(isPhoneLinkClick({ target: null }), false);
});

test('private pages are recognised', () => {
	for (const p of ['/admin', '/admin/orders', '/login', '/add-photos/key']) {
		assert.equal(isPrivatePath(p), true, p);
	}
	for (const p of ['/', '/shop', '/administrator-desk']) assert.equal(isPrivatePath(p), false, p);
});

test('only paid orders are reported, before tax', async () => {
	const stripeWith = (/** @type {any} */ session) => ({
		checkout: { sessions: { retrieve: async () => session } }
	});
	const paid = {
		id: 'cs_live_a',
		payment_status: 'paid',
		payment_intent: 'pi_1',
		amount_total: 10700,
		total_details: { amount_tax: 700 },
		currency: 'usd'
	};
	assert.deepEqual(await getPurchaseSummary('cs_live_a', stripeWith(paid)), {
		id: 'pi_1',
		value: 100,
		currency: 'USD'
	});
	assert.equal(
		await getPurchaseSummary('cs_live_a', stripeWith({ ...paid, payment_status: 'unpaid' })),
		null
	);
	assert.equal(await getPurchaseSummary('junk', stripeWith(paid)), null);
	assert.equal(await getPurchaseSummary(null, stripeWith(paid)), null);
});

test('a slow Stripe cannot hold up the confirmation page', async () => {
	/** @type {any} */
	let options;
	const stripe = {
		checkout: {
			sessions: {
				retrieve: async (/** @type {any[]} */ ...args) => {
					options = args[2];
					throw new Error('timed out');
				}
			}
		}
	};
	const original = console.error;
	console.error = () => {};
	try {
		assert.equal(await getPurchaseSummary('cs_live_a', stripe), null);
	} finally {
		console.error = original;
	}
	assert.ok(options.timeout <= 5000);
	assert.equal(options.maxNetworkRetries, 0);
});
