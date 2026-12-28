/**
 * Email the customer once their paid order is recorded, and note on the order
 * when it went out. The database and mailer are passed in so it can be unit
 * tested.
 *
 * Runs after the webhook has answered Stripe, so problems are logged instead of
 * thrown: the order is already safe, and staff see "Not emailed" on it.
 */
import { renderOrderConfirmationEmail } from './orderConfirmationEmail.js';

/** Provider errors can quote the recipient. @param {unknown} e */
const safeMessage = (e) =>
	(e instanceof Error ? e.message : String(e)).replace(/[^\s"'<>]+@[^\s"'<>]+/g, '[email]');

/**
 * @param {{
 *   db: any,
 *   session: any,
 *   send: ((email: { to: string, subject: string, html: string, text: string }) => Promise<unknown>) | null,
 *   now?: Date,
 *   ownMailbox?: boolean
 * }} params `send` is null when email isn't set up.
 * @returns {Promise<'sent' | 'not_set_up' | 'no_email' | 'order_not_found' | 'send_failed'>}
 */
export async function sendOrderConfirmation({
	db,
	session,
	send,
	now = new Date(),
	ownMailbox = false
}) {
	if (!send) {
		console.warn('[confirmation] Email is not set up, so no confirmation was sent.');
		return 'not_set_up';
	}

	const load = () =>
		db.from('orders').select('*').eq('stripe_session_id', session.id).maybeSingle();

	const { data: order, error: loadError } = await load();
	if (loadError || !order) {
		console.error('[confirmation] Could not load the order:', loadError?.message ?? 'not found');
		return 'order_not_found';
	}
	const to = order.customer_email;
	if (!to?.includes('@')) return 'no_email';

	try {
		const email = renderOrderConfirmationEmail({
			order,
			totalCents: session.amount_total,
			now,
			ownMailbox
		});
		await send({ to, ...email });
	} catch (e) {
		console.error(`[confirmation] Email for order ${order.id} failed:`, safeMessage(e));
		return 'send_failed';
	}

	// Read again so a change staff made in the meantime isn't overwritten.
	const { data: fresh, error: reloadError } = await load();
	const { error: saveError } = fresh
		? await db
				.from('orders')
				.update({
					shipping_address: { ...fresh.shipping_address, confirmation_sent_at: now.toISOString() }
				})
				.eq('id', order.id)
		: { error: reloadError ?? { message: 'not found' } };
	if (saveError) {
		console.error(
			`[confirmation] Email for order ${order.id} sent but not recorded:`,
			saveError.message
		);
	}
	return 'sent';
}
