/**
 * Strict validation of the cart payload shared by checkout and the setup
 * quote. Returns clean items or a 400-style error message.
 *
 * Each item: string id (non-empty, bounded), integer quantity 1..99,
 * optional boolean `setup`, optional string `color`.
 */
export const MAX_LINE_QUANTITY = 99;

/**
 * @param {unknown} items
 * @returns {{ ok: true, items: { id: string, quantity: number, color?: string, setup?: boolean }[] }
 *   | { ok: false, error: string }}
 */
export function validateCartItems(items) {
	if (!Array.isArray(items) || items.length === 0) {
		return { ok: false, error: 'Cart is empty.' };
	}
	if (items.length > 100) return { ok: false, error: 'Too many items in cart.' };

	/** @type {{ id: string, quantity: number, color?: string, setup?: boolean }[]} */
	const clean = [];
	for (const raw of items) {
		const item = /** @type {any} */ (raw);
		if (!item || typeof item !== 'object') return { ok: false, error: 'Invalid cart item.' };
		if (typeof item.id !== 'string' || item.id.length === 0 || item.id.length > 100) {
			return { ok: false, error: 'Invalid cart item.' };
		}
		const q = item.quantity;
		if (!Number.isInteger(q) || q < 1 || q > MAX_LINE_QUANTITY) {
			return {
				ok: false,
				error: `Invalid quantity (use a whole number from 1 to ${MAX_LINE_QUANTITY}).`
			};
		}
		if (item.color !== undefined && typeof item.color !== 'string') {
			return { ok: false, error: 'Invalid cart item.' };
		}
		if (item.setup !== undefined && typeof item.setup !== 'boolean') {
			return { ok: false, error: 'Invalid setup selection.' };
		}
		clean.push({
			id: item.id,
			quantity: q,
			...(item.color !== undefined ? { color: item.color } : {}),
			...(item.setup !== undefined ? { setup: item.setup } : {})
		});
	}
	return { ok: true, items: clean };
}
