import { json } from '@sveltejs/kit';
import { handleShippingQuote } from '$lib/server/deliveryQuoteHandler.js';

/**
 * POST /api/shipping-quote
 *
 * Pre-checkout delivery fee preview. Expected body: { zip: string }
 * (5 digits or ZIP+4). Computed from the code price table in
 * $lib/constants/delivery.js, not from the database. Checkout recomputes
 * this fee server-side independently rather than trusting this response.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const { status, body: payload } = await handleShippingQuote(body);
	return json(payload, { status });
}
