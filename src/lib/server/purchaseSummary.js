/** Ad tracking must not hold up the order confirmation page. */
const STRIPE_TIMEOUT_MS = 3000;

/**
 * What the ad networks need to know about a paid order: a reference, the
 * amount before tax, and the currency. No customer details.
 *
 * @param {string | null} sessionId
 * @param {{ checkout: { sessions: { retrieve: (id: string, params: any, options: any) => Promise<any> } } }} stripe
 * @returns {Promise<{ id: string, value: number, currency: string } | null>}
 */
export async function getPurchaseSummary(sessionId, stripe) {
	if (!sessionId || !/^cs_(live|test)_[A-Za-z0-9]+$/.test(sessionId)) return null;
	try {
		const session = await stripe.checkout.sessions.retrieve(
			sessionId,
			{},
			{ timeout: STRIPE_TIMEOUT_MS, maxNetworkRetries: 0 }
		);
		if (session.payment_status !== 'paid') return null;
		const cents = (session.amount_total ?? 0) - (session.total_details?.amount_tax ?? 0);
		return {
			// The payment's own id, so the checkout session id isn't shared as data.
			id: typeof session.payment_intent === 'string' ? session.payment_intent : session.id,
			value: cents / 100,
			currency: String(session.currency ?? 'usd').toUpperCase()
		};
	} catch (err) {
		console.error('Could not load the order for the success page:', err);
		return null;
	}
}
