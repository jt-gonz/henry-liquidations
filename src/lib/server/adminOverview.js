/**
 * Counts for the "Needs attention" list on the admin Overview page.
 *
 * Count-only queries (head: true), because Supabase returns at most 1000 rows
 * and counting fetched rows would silently stop there. A count that could not be
 * read is null, never 0, so a failure can't look like "nothing to do".
 *
 * Takes the database client as an argument so it can be unit tested.
 */

/**
 * Paid orders still to deliver, or to get ready for pickup. A pickup leaves the
 * list once its ready email has gone out, and any order once it is marked done.
 */
export const NEEDS_ACTION =
	'fulfillment_method.eq.ship,and(fulfillment_method.eq.pickup,shipping_address->>pickup_ready_sent_at.is.null)';

/** Matches the inventory page: 1 to 3 left counts as low. */
const LOW_STOCK_MAX = 3;

/** A bundle has no stock of its own: its pieces are what get restocked. */
const NOT_A_BUNDLE = 'bundle_component_ids.is.null,bundle_component_ids.eq.{}';

/**
 * @param {string} name Used in the server log.
 * @param {() => PromiseLike<{ count: number | null, error: { message: string } | null }>} query
 * @returns {Promise<number | null>}
 */
async function readCount(name, query) {
	try {
		const { count, error } = await query();
		if (error) throw new Error(error.message);
		return count ?? null;
	} catch (e) {
		console.error(`Failed to count ${name}:`, e instanceof Error ? e.message : e);
		return null;
	}
}

/**
 * @param {any} db Service-role Supabase client.
 * @returns {Promise<{ orders: number | null, chats: number | null, low: number | null, sold: number | null }>}
 */
export async function getAttentionCounts(db) {
	/** @param {string} table */
	const counting = (table) => db.from(table).select('id', { count: 'exact', head: true });

	const [orders, chats, low, sold] = await Promise.all([
		// Same rule as "Needs action" on the orders page.
		readCount('orders to prepare', () =>
			counting('orders')
				.eq('payment_status', 'paid')
				.is('shipping_address->>completed_at', null)
				.or(NEEDS_ACTION)
		),
		readCount('chats waiting', () => counting('chat_conversations').eq('status', 'waiting')),
		readCount('low stock products', () =>
			counting('products')
				.gte('stock_quantity', 1)
				.lte('stock_quantity', LOW_STOCK_MAX)
				.or(NOT_A_BUNDLE)
		),
		// Items with no stock count are sold out when in_stock is off.
		readCount('sold out products', () =>
			counting('products')
				.or('stock_quantity.lte.0,and(stock_quantity.is.null,in_stock.eq.false)')
				.or(NOT_A_BUNDLE)
		)
	]);

	return { orders, chats, low, sold };
}
