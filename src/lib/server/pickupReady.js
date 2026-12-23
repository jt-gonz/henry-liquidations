/**
 * Send the ready-for-pickup email for one order and record when it went out.
 * The database and mailer are passed in so it can be unit tested.
 */
import { renderPickupReadyEmail } from './pickupReadyEmail.js';

/** @param {number} status @param {string} error */
const refuse = (status, error) => ({ ok: /** @type {const} */ (false), status, error });

const NOT_RECORDED =
	"The email was sent, but it couldn't be recorded on the order. Please don't send it again.";

/**
 * @param {{
 *   db: any,
 *   orderId: string,
 *   send: (email: { from: string, to: string, subject: string, html: string, text: string }) => Promise<unknown>,
 *   from: string | undefined,
 *   now?: Date,
 *   resend?: boolean,
 *   ownMailbox?: boolean
 * }} params
 * @returns {Promise<{ ok: true, sentAt: string, warning?: string } | { ok: false, status: number, error: string }>}
 */
export async function sendPickupReady({
	db,
	orderId,
	send,
	from,
	now = new Date(),
	resend = false,
	ownMailbox = false
}) {
	const load = () => db.from('orders').select('*').eq('id', orderId).single();

	const { data: order, error: loadError } = await load();
	if (loadError || !order) return refuse(404, 'Order not found.');
	if (order.payment_status !== 'paid') return refuse(400, "This order isn't paid.");
	if (order.fulfillment_method !== 'pickup') return refuse(400, "This isn't a pickup order.");
	const to = order.customer_email;
	if (!to || to === 'unknown' || !to.includes('@')) {
		return refuse(400, "There's no email address on this order.");
	}
	if (!from) return refuse(503, "Email isn't set up yet.");
	if (order.shipping_address?.pickup_ready_sent_at && !resend) {
		return refuse(409, 'The pickup email was already sent.');
	}

	const email = renderPickupReadyEmail({ items: order.items ?? [], now, ownMailbox });
	await send({ from, to, ...email });

	// The email is out: from here on, failures are warnings, never errors.
	const sentAt = now.toISOString();
	try {
		const { data: fresh, error: reloadError } = await load();
		if (reloadError || !fresh) throw new Error(reloadError?.message ?? 'order not found');
		const { error: saveError } = await db
			.from('orders')
			.update({ shipping_address: { ...fresh.shipping_address, pickup_ready_sent_at: sentAt } })
			.eq('id', orderId)
			.select('id')
			.single();
		if (saveError) throw new Error(saveError.message);
	} catch (e) {
		console.error(
			`Pickup email for order ${orderId} sent but not recorded:`,
			e instanceof Error ? e.message : e
		);
		return { ok: true, sentAt, warning: NOT_RECORDED };
	}
	return { ok: true, sentAt };
}
