/**
 * Checks the delivery address the customer typed on Stripe's checkout page
 * against the ZIP code the delivery fee was quoted for in the cart.
 *
 * The fee is priced from the cart ZIP before Stripe collects the address,
 * and Stripe's hosted page can't restrict the postal code, so a customer can
 * quote a nearby ZIP and then enter an address farther away. The webhook
 * runs this after payment and stores the result on the order, so staff see
 * a warning (and the fee the real address would have cost) before
 * scheduling the delivery.
 *
 * Relative imports (no $lib alias) so plain `node --test` can load it.
 */
import { getDeliveryQuote, loadZipTable } from './deliveryQuote.js';
import { parseZip } from '../utils/zip.js';

/**
 * @typedef {Object} DeliveryAddressMismatch
 * @property {string | null} quoted_zip     ZIP the fee was charged for
 * @property {string | null} address_zip    5-digit ZIP of the address entered on Stripe
 * @property {number | null} quoted_fee     fee charged
 * @property {number | null} address_fee    fee for the entered address, null if it can't be priced
 * @property {string | null} address_problem why the entered address can't be priced, if so
 */

/**
 * @param {{ quotedZip: unknown, quotedFee: unknown, shippingDetails: any }} input
 * @param {Parameters<typeof getDeliveryQuote>[1]} [zipLoader] injectable for tests
 * @returns {Promise<DeliveryAddressMismatch | null>} null when the address matches the quote
 */
export async function checkDeliveryAddress(
	{ quotedZip, quotedFee, shippingDetails },
	zipLoader = loadZipTable
) {
	const quoted = parseZip(quotedZip);
	const entered = parseZip(shippingDetails?.address?.postal_code);
	const fee =
		quotedFee === null || quotedFee === undefined || quotedFee === '' ? null : Number(quotedFee);

	if (quoted && entered && quoted === entered) return null;

	/** @type {DeliveryAddressMismatch} */
	const result = {
		quoted_zip: quoted,
		address_zip: entered,
		quoted_fee: Number.isFinite(fee) ? fee : null,
		address_fee: null,
		address_problem: null
	};

	if (!entered) {
		result.address_problem = 'The address has no valid ZIP code.';
		return result;
	}

	const quote = await getDeliveryQuote(entered, zipLoader);
	if (quote.ok) {
		// Different ZIP but same price tier: still flag it, since the ZIP differs,
		// but staff can see no extra charge is due.
		result.address_fee = quote.fee;
	} else {
		result.address_problem = quote.error;
	}
	return result;
}
