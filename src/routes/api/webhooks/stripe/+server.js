import { json, text } from '@sveltejs/kit';
import Stripe from 'stripe';
import { env } from '$env/dynamic/private';
import { stripe } from '$lib/server/stripe.js';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { fulfillCheckoutSession } from '$lib/server/fulfillOrder.js';
import { runAfterResponse } from '$lib/server/background.js';
import { recordOrdered } from '$lib/server/cartLog.js';
import { deliverEmail, emailSettings } from '$lib/server/mailer.js';
import { sendOrderConfirmation } from '$lib/server/orderConfirmation.js';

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
 * The customer's confirmation email goes out after the response, only from the
 * delivery that recorded the order. A failed email never fails the webhook.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	// An empty secret would accept forged events, so refuse to run without one.
	const webhookSecret = env.STRIPE_WEBHOOK_SECRET;
	if (!webhookSecret) {
		console.error('STRIPE_WEBHOOK_SECRET is not set');
		return text('Webhook is not configured', { status: 500 });
	}

	const body = await request.text();
	const signature = request.headers.get('stripe-signature');

	if (!signature) {
		return text('Missing stripe-signature header', { status: 400 });
	}

	/** @type {Stripe.Event} */
	let event;
	try {
		event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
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
		if (result === 'recorded') {
			runAfterResponse(recordOrdered(supabaseAdmin, session), 'mark cart as bought');
			const settings = emailSettings(env);
			runAfterResponse(
				sendOrderConfirmation({
					db: supabaseAdmin,
					session,
					send: settings ? (email) => deliverEmail(settings, email) : null,
					ownMailbox: settings?.provider === 'gmail'
				}),
				'send the order confirmation email'
			);
		}
	}

	return json({ received: true });
}
