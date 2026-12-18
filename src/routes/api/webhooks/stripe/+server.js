import { json, text } from '@sveltejs/kit';
import Stripe from 'stripe';
import { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } from '$env/static/private';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { fulfillCheckoutSession } from '$lib/server/fulfillOrder.js';

const stripe = new Stripe(STRIPE_SECRET_KEY);

/**
 * POST /api/webhooks/stripe
 *
 * Verifies the Stripe signature, then records paid Checkout Sessions as
 * orders and decrements stock (see $lib/server/fulfillOrder.js).
 *
 * - `checkout.session.completed`: card payments arrive here already paid.
 * - `checkout.session.async_payment_succeeded`: delayed methods (e.g. ACH)
 *   are recorded only once the money has actually cleared.
 *
 * Returns a 5xx when an order could not be recorded so Stripe retries;
 * fulfillment is idempotent, so retries and duplicate deliveries are safe.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	const body = await request.text();
	const signature = request.headers.get('stripe-signature');

	if (!signature) {
		return text('Missing stripe-signature header', { status: 400 });
	}

	/** @type {Stripe.Event} */
	let event;
	try {
		event = stripe.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET);
	} catch (err) {
		console.error('Webhook signature verification failed:', /** @type {Error} */ (err).message);
		return text('Invalid signature', { status: 400 });
	}

	if (
		event.type === 'checkout.session.completed' ||
		event.type === 'checkout.session.async_payment_succeeded'
	) {
		const session = /** @type {Stripe.Checkout.Session} */ (event.data.object);
		const { status, result } = await fulfillCheckoutSession(session, { db: supabaseAdmin });
		console.log(`[webhook] ${event.type} ${session.id}: ${result}`);
		if (status >= 400) {
			return json({ received: true, error: result }, { status });
		}
	}

	return json({ received: true });
}
