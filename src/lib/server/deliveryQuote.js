/**
 * The ONE server-side delivery fee calculation. The cart quote endpoint
 * (/api/shipping-quote) and checkout (/api/checkout) both call this, so the
 * fee a customer sees before paying is always the fee they are charged.
 *
 * Prices and tiers come from the code table in $lib/constants/delivery.js
 * (the Supabase `shipping_rates` table is no longer read for delivery).
 * Distance is straight-line, from the ZIP 47904 centroid to the customer's
 * ZIP centroid (US Census 2022 Gazetteer via `us-zips`).
 *
 * Relative imports (no $lib alias) so this module can be unit-tested with
 * plain `node --test`.
 */
import {
	DELIVERY_TIERS,
	STORE_ZIP,
	STORE_PHONE_DISPLAY,
	DELIVERY_LIMIT_MILES,
	deliveryTierForMiles
} from '../constants/delivery.js';
import { haversineMiles } from '../utils/distance.js';
import { parseZip } from '../utils/zip.js';

/** @typedef {Record<string, { latitude: number, longitude: number }>} ZipTable */

/** @type {ZipTable | null} */
let cachedZips = null;

/**
 * Lazy, server-only load of the ZIP centroid table (never sent to browsers).
 * @returns {Promise<ZipTable>}
 */
export async function loadZipTable() {
	if (!cachedZips) {
		const mod = await import('us-zips');
		cachedZips = /** @type {ZipTable} */ (mod.default ?? mod);
	}
	return cachedZips;
}

/**
 * @typedef {{ ok: true, zip: string, fee: number, label: string, miles: number, tierLabel: string }
 *   | { ok: false, reason: 'invalid' | 'unknown' | 'too_far', error: string }} DeliveryQuote
 */

/**
 * Quote the delivery fee for a customer ZIP (5 digits or ZIP+4; only the
 * first 5 digits are used).
 *
 * Fail-closed rules (never silently $0 or a guessed tier):
 * - not a 5-digit/ZIP+4 value  -> `invalid`
 * - ZIP not in the dataset      -> `unknown` (call the store)
 * - farther than DELIVERY_LIMIT_MILES (100.0 mi, inclusive, after 0.1-mile
 *   rounding) -> `too_far`: outside our delivery area
 *
 * @param {unknown} zipInput
 * @param {() => Promise<ZipTable>} [zipLoader] injectable for tests
 * @returns {Promise<DeliveryQuote>}
 */
export async function getDeliveryQuote(zipInput, zipLoader = loadZipTable) {
	const zip = parseZip(zipInput);
	if (!zip) {
		return { ok: false, reason: 'invalid', error: 'Please enter a valid 5-digit ZIP code.' };
	}

	const callUs = `Please call us at ${STORE_PHONE_DISPLAY} or choose in-store pickup.`;

	let zips;
	try {
		zips = await zipLoader();
	} catch (err) {
		console.error('Failed to load ZIP table:', err);
		return {
			ok: false,
			reason: 'unknown',
			error: `We couldn't calculate delivery right now. ${callUs}`
		};
	}

	const dest = zips[zip];
	const origin = zips[STORE_ZIP];
	if (!dest || !origin) {
		return {
			ok: false,
			reason: 'unknown',
			error: `We couldn't find that ZIP code for delivery. ${callUs}`
		};
	}

	const miles = Math.round(haversineMiles(origin, dest) * 10) / 10;
	const tier = deliveryTierForMiles(miles);
	if (!tier) {
		return {
			ok: false,
			reason: 'too_far',
			error: `That ZIP code is outside our delivery area (we deliver up to ${DELIVERY_LIMIT_MILES} miles). Please call us at ${STORE_PHONE_DISPLAY} or choose in-store pickup.`
		};
	}

	return {
		ok: true,
		zip,
		fee: tier.price,
		label: `Delivery (${tier.label})`,
		miles,
		tierLabel: tier.label
	};
}

/**
 * Shipping decision for checkout. Pickup never has a shipping line; ship
 * always goes through getDeliveryQuote (fail-closed). The client never
 * supplies a fee, only the fulfillment method and ZIP.
 *
 * @param {'ship' | 'pickup'} method
 * @param {unknown} zipInput
 * @param {Parameters<typeof getDeliveryQuote>[1]} [zipLoader]
 * @returns {Promise<{ ok: true, shipping: null | { fee: number, label: string, zip: string } }
 *   | { ok: false, error: string }>}
 */
export async function getFulfillmentShipping(method, zipInput, zipLoader) {
	if (method !== 'ship') return { ok: true, shipping: null };
	const quote = await getDeliveryQuote(zipInput, zipLoader);
	if (!quote.ok) return { ok: false, error: quote.error };
	return { ok: true, shipping: { fee: quote.fee, label: quote.label, zip: quote.zip } };
}

/** Sanity export so tests can assert the table used is the shared one. */
export { DELIVERY_TIERS };
