/**
 * Mark a paid order as finished (picked up or delivered), or undo that.
 *
 * Kept in the shipping_address JSON next to pickup_ready_sent_at, so the orders
 * table needs no new column. The JSON is read again right before the write to
 * keep whatever else was saved there.
 *
 * @param {any} db Service-role Supabase client.
 * @param {string} orderId
 * @param {boolean} done
 * @param {Date} [now]
 * @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>}
 */
export async function setOrderDone(db, orderId, done, now = new Date()) {
	const { data: order, error: readError } = await db
		.from('orders')
		.select('payment_status, shipping_address')
		.eq('id', orderId)
		.maybeSingle();
	if (readError) {
		return { ok: false, status: 500, error: 'The order did not load. Please try again.' };
	}
	if (!order) return { ok: false, status: 404, error: 'This order could not be found.' };
	if (order.payment_status !== 'paid') {
		return { ok: false, status: 409, error: 'Only a paid order can be marked done.' };
	}

	const details = { ...order.shipping_address };
	if (done) details.completed_at = now.toISOString();
	else delete details.completed_at;

	const { error } = await db.from('orders').update({ shipping_address: details }).eq('id', orderId);
	if (error) {
		return { ok: false, status: 500, error: 'The change did not save. Please try again.' };
	}
	return { ok: true };
}
