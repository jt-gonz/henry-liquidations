import Stripe from 'stripe';
import { STRIPE_WEBHOOK_SECRET } from '$app/env/private';
import { stripe } from '#lib/server/stripe.js';
import { supabaseAdmin } from '#lib/server/supabase.js';
import { fulfillCheckoutSession } from '#lib/server/fulfillOrder.js';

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
	// An empty secret would accept forged events, so refuse to run without one.
	const webhookSecret = STRIPE_WEBHOOK_SECRET;
	if (!webhookSecret) {
		console.error('STRIPE_WEBHOOK_SECRET is not set');
		return new Response('Webhook is not configured', { status: 500 });
	}

	const body = await request.text();
	const signature = request.headers.get('stripe-signature');

	if (!signature) {
		return new Response('Missing stripe-signature header', { status: 400 });
	}

	/** @type {Stripe.Event} */
	let event;
	try {
		event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
	} catch (err) {
		console.error('Webhook signature verification failed:', /** @type {Error} */ (err).message);
		return new Response('Invalid signature', { status: 400 });
	}

	if (
		event.type === 'checkout.session.completed' ||
		event.type === 'checkout.session.async_payment_succeeded'
	) {
		const session = /** @type {Stripe.Checkout.Session} */ (event.data.object);
		const { status, result } = await fulfillCheckoutSession(session, { db: supabaseAdmin });
		console.log(`[webhook] ${event.type} ${session.id}: ${result}`);
		if (status >= 400) {
			return Response.json({ received: true, error: result }, { status });
		}
	}

	return Response.json({ received: true });
}
