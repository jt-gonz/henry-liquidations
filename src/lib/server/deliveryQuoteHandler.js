import { getDeliveryQuote } from './deliveryQuote.js';

/**
 * Logic of POST /api/shipping-quote, separated from SvelteKit so it can be
 * tested without Supabase, Stripe or a running server. Not authenticated; it
 * only reveals a delivery fee for a ZIP. Checkout recomputes the fee on the
 * server and never uses this response.
 *
 * @param {unknown} body parsed JSON body
 * @param {Parameters<typeof getDeliveryQuote>[1]} [zipLoader]
 * @returns {Promise<{ status: number, body: Record<string, unknown> }>}
 */
export async function handleShippingQuote(body, zipLoader) {
	const zip = /** @type {any} */ (body)?.zip;
	if (!zip) {
		return { status: 400, body: { error: 'ZIP code is required.' } };
	}

	const quote = await getDeliveryQuote(zip, zipLoader);
	if (!quote.ok) {
		return { status: 400, body: { error: quote.error } };
	}
	return { status: 200, body: { fee: quote.fee, label: quote.label, miles: quote.miles } };
}
