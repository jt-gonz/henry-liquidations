import { describeSetupOptions, computeSetup } from './setupQuote.js';
import { validateCartItems } from './cartValidation.js';

/**
 * Logic of POST /api/setup-quote (cart preview of setup availability and
 * prices), separated from SvelteKit so it can be unit-tested with mocks.
 * The cart UI uses it for display only; checkout recomputes everything.
 *
 * Body: { items: [{ id, quantity, setup? }], floor?, fulfillmentMethod? }
 *
 * @param {unknown} body
 * @param {(ids: string[]) => Promise<Map<string, any> | null>} fetchProducts
 * @returns {Promise<{ status: number, body: Record<string, unknown> }>}
 */
export async function handleSetupQuote(body, fetchProducts) {
	const b = /** @type {any} */ (body);
	const checked = validateCartItems(b?.items);
	if (!checked.ok) return { status: 400, body: { error: checked.error } };

	const productMap = await fetchProducts(checked.items.map((i) => i.id));
	if (!productMap) return { status: 500, body: { error: 'Failed to verify products.' } };

	const method = b?.fulfillmentMethod === 'ship' ? 'ship' : 'pickup';
	const options = describeSetupOptions(checked.items, productMap);
	const result = computeSetup({
		fulfillmentMethod: method,
		cartItems: checked.items,
		productMap,
		floor: b?.floor
	});
	if (!result.ok) return { status: 400, body: { error: result.error, options } };
	return { status: 200, body: { options, setup: result.setup } };
}
