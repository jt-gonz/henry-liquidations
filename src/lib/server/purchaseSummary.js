/**
 * What the order confirmation page reports to Google Ads about a sale. Read
 * from Stripe, so opening the page without paying reports nothing.
 * Kept free of SvelteKit imports so it can be unit tested.
 */

/** Tracking must not hold up the confirmation page. */
const STRIPE_TIMEOUT_MS = 3000;

/**
 * @param {any} stripe
 * @param {string | null} sessionId Checkout Session id from the success URL
 * @returns {Promise<import('../utils/googleAds.js').Purchase | null>}
 */
export async function getPurchaseSummary(stripe, sessionId) {
	if (!sessionId || !/^cs_(live|test)_\w+$/.test(sessionId)) return null;
	try {
		const session = await stripe.checkout.sessions.retrieve(
			sessionId,
			{},
			{ timeout: STRIPE_TIMEOUT_MS, maxNetworkRetries: 0 }
		);
		if (session.payment_status !== 'paid') return null;
		return {
			// Goods, delivery and setup, before sales tax.
			value: (session.amount_subtotal ?? 0) / 100,
			currency: (session.currency ?? 'usd').toUpperCase(),
			transactionId: session.id
		};
	} catch (err) {
		console.error('Could not read the order for ad tracking:', err);
		return null;
	}
}
