import { json } from '@sveltejs/kit';
import { handleShippingQuote } from '$lib/server/deliveryQuoteHandler.js';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { runAfterResponse } from '$lib/server/background.js';
import { cartVisitor, recordDeliveryFee } from '$lib/server/cartLog.js';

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
export async function POST(event) {
	let body;
	try {
		body = await event.request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const { status, body: payload } = await handleShippingQuote(body);
	const visitorId = cartVisitor(event, process.env.VERCEL_ENV);
	if (visitorId && 'fee' in payload && typeof payload.fee === 'number') {
		runAfterResponse(
			recordDeliveryFee(supabaseAdmin, visitorId, payload.fee),
			'record the delivery price'
		);
	}
	return json(payload, { status });
}
