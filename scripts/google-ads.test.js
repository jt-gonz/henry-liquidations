// Run with: npm test. Mocks only: no Stripe, Google or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	googleAdsConfig,
	startGoogleAds,
	sendPurchase,
	sendCallClick
} from '../src/lib/utils/googleAds.js';
import { getPurchaseSummary } from '../src/lib/server/purchaseSummary.js';

const config = { id: 'AW-123', purchaseLabel: 'buy', callLabel: 'call' };
const purchase = { value: 499.99, currency: 'USD', transactionId: 'cs_live_1' };

function fakeWindow() {
	/** @type {any[]} */
	const scripts = [];
	return /** @type {any} */ ({
		scripts,
		document: {
			createElement: () => ({}),
			head: { appendChild: (/** @type {any} */ s) => scripts.push(s) }
		}
	});
}
/** @param {any} win */
const conversions = (win) =>
	(win.dataLayer ?? [])
		.map((/** @type {any} */ a) => [...a])
		.filter((/** @type {any[]} */ a) => a[1] === 'conversion')
		.map((/** @type {any[]} */ a) => a[2]);
/** @param {string} selector */
const clickOn = (selector) => ({
	target: { closest: (/** @type {string} */ s) => (s === selector ? {} : null) }
});

test('google ads: off without a valid id', () => {
	assert.equal(googleAdsConfig({}), null);
	assert.equal(googleAdsConfig({ PUBLIC_GOOGLE_ADS_ID: 'G-ABC' }), null);
	const win = fakeWindow();
	startGoogleAds(null, win);
	sendPurchase(null, win, purchase);
	sendCallClick(null, win, clickOn('a[href^="tel:"]'));
	assert.equal(win.scripts.length, 0);
	assert.equal(win.gtag, undefined);
});

test('google ads: tag loads once, with ad personalization off', () => {
	const win = fakeWindow();
	startGoogleAds(config, win);
	startGoogleAds(config, win);
	assert.equal(win.scripts.length, 1);
	assert.match(win.scripts[0].src, /\?id=AW-123$/);
	assert.ok(
		win.dataLayer.some(
			(/** @type {any} */ a) => a[1] === 'allow_ad_personalization_signals' && a[2] === false
		)
	);
});

test('google ads: purchase carries value and order id, even before the layout starts the tag', () => {
	const win = fakeWindow();
	sendPurchase(config, win, purchase);
	assert.deepEqual(conversions(win), [
		{ send_to: 'AW-123/buy', value: 499.99, currency: 'USD', transaction_id: 'cs_live_1' }
	]);
	assert.equal(win.dataLayer[0][0], 'js');
});

test('google ads: nothing sent without a purchase or a label', () => {
	const win = fakeWindow();
	sendPurchase(config, win, null);
	sendPurchase({ ...config, purchaseLabel: '' }, win, purchase);
	sendCallClick({ ...config, callLabel: '' }, win, clickOn('a[href^="tel:"]'));
	assert.deepEqual(conversions(win), []);
});

test('google ads: only phone links count as calls', () => {
	const win = fakeWindow();
	sendCallClick(config, win, clickOn('button'));
	assert.deepEqual(conversions(win), []);
	sendCallClick(config, win, clickOn('a[href^="tel:"]'));
	assert.deepEqual(conversions(win), [{ send_to: 'AW-123/call' }]);
});

/** @param {any} session */
const fakeStripe = (session) => ({
	checkout: {
		sessions: {
			retrieve: async () => {
				if (session instanceof Error) throw session;
				return session;
			}
		}
	}
});

test('purchase summary: paid order gives the pre-tax amount', async () => {
	const session = {
		id: 'cs_live_1',
		payment_status: 'paid',
		amount_subtotal: 57999,
		amount_total: 62059,
		currency: 'usd'
	};
	assert.deepEqual(await getPurchaseSummary(fakeStripe(session), 'cs_live_1'), {
		value: 579.99,
		currency: 'USD',
		transactionId: 'cs_live_1'
	});
});

test('purchase summary: unpaid, bad id and Stripe errors give nothing', async () => {
	const unpaid = fakeStripe({ id: 'cs_live_1', payment_status: 'unpaid' });
	assert.equal(await getPurchaseSummary(unpaid, 'cs_live_1'), null);
	assert.equal(await getPurchaseSummary(unpaid, null), null);
	assert.equal(await getPurchaseSummary(unpaid, '../customers'), null);
	const original = console.error;
	console.error = () => {};
	try {
		assert.equal(await getPurchaseSummary(fakeStripe(new Error('down')), 'cs_live_1'), null);
	} finally {
		console.error = original;
	}
});
