/**
 * What the store still has to do with an order, for the admin pages.
 * @param {any} order
 * @returns {{ tone: 'good' | 'warn' | 'bad' | 'neutral', text: string }}
 */
export function orderStatus(order) {
	if (order.payment_status === 'refunded') return { tone: 'neutral', text: 'Refunded' };
	if (order.payment_status === 'failed') return { tone: 'bad', text: 'Payment failed' };
	if (order.payment_status !== 'paid') return { tone: 'neutral', text: 'Not paid' };
	if (order.shipping_address?.completed_at) return { tone: 'neutral', text: 'Done' };
	if (order.fulfillment_method === 'ship') return { tone: 'warn', text: 'To deliver' };
	if (order.fulfillment_method !== 'pickup') return { tone: 'good', text: 'Paid' };
	return order.shipping_address?.pickup_ready_sent_at
		? { tone: 'good', text: 'Ready, email sent' }
		: { tone: 'warn', text: 'To get ready' };
}
