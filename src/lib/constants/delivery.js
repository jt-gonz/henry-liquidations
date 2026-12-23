/**
 * In-store delivery and setup prices, transcribed from the price sign in the
 * store (photo supplied by the owner). Single source of truth for the
 * /delivery page and the ZIP estimator.
 *
 * This is the ONE delivery price table: the /delivery page, the shipping
 * policy page, the ZIP estimator, the cart quote (/api/shipping-quote) and
 * checkout (/api/checkout) all use it, via $lib/server/deliveryQuote.js. The
 * Supabase `shipping_rates` table is no longer read for delivery fees.
 *
 * TODO(owner): confirm every figure below against the sign before launch.
 */

export const STORE_ADDRESS = '1355 Sagamore Pkwy N, Lafayette, IN 47904';

/**
 * The store location for distance estimates is the centroid of ZIP 47904,
 * taken from the same offline dataset used for customer ZIPs (US Census
 * Bureau 2022 Gazetteer ZCTA file, via the `us-zips` package), so both ends
 * of the measurement use identical data. It is not the exact street address.
 */
export const STORE_ZIP = '47904';

export const STORE_PHONE_DISPLAY = '(765) 977-2492';
export const STORE_PHONE_TEL = '+17659772492';
export const STORE_EMAIL = 'henrysliquidationstore@gmail.com';

/**
 * Delivery price tiers by straight-line distance from the store.
 *
 * Boundary rule: each tier's `maxMiles` is INCLUSIVE and distances are
 * compared after rounding to the nearest 0.1 mile (the value shown to the
 * customer). So exactly 10.0 miles is $80, 10.1 is $90, 20.0 is $90, and so
 * on. Distances under 1 mile are treated as the first tier (the sign says
 * "1-10 miles"). The last tier ends at DELIVERY_LIMIT_MILES (inclusive);
 * anything farther is outside the delivery area and gets no price.
 *
 * `label` is how each tier is worded in the table.
 *
 * TODO(owner): the sign has no 10-20 mile tier. $90 for 10-20 miles is an
 * OWNER DECISION, not printed on the sign.
 */
/**
 * Delivery limit (owner decision): we do not deliver beyond this straight-line
 * distance. The same inclusive 0.1-mile-rounded rule applies, so 100.0 miles
 * is still deliverable and 100.1 is not. Checkout and /api/shipping-quote
 * refuse farther ZIPs; /delivery tells the customer to call.
 */
export const DELIVERY_LIMIT_MILES = 100;

export const DELIVERY_TIERS = [
	{ maxMiles: 10, price: 80, label: '1–10 miles' },
	{ maxMiles: 20, price: 90, label: '10–20 miles', fromOwnerDecision: true },
	{ maxMiles: 40, price: 100, label: '20–40 miles' },
	{ maxMiles: 50, price: 140, label: '40–50 miles' },
	// The sign says "50+ miles"; with the 100-mile limit this means over 50 up to 100.
	{ maxMiles: DELIVERY_LIMIT_MILES, price: 199, label: '50–100 miles' }
];

/** @param {number} n */
export function formatUsd(n) {
	return `$${n}`;
}

/**
 * Map a straight-line distance in miles to a delivery tier (see the boundary
 * rule above). Returns null when the distance is beyond DELIVERY_LIMIT_MILES
 * (outside the delivery area): callers must refuse, never price it.
 *
 * @param {number} miles non-negative, finite distance in miles
 * @returns {(typeof DELIVERY_TIERS)[number] | null}
 */
export function deliveryTierForMiles(miles) {
	if (!Number.isFinite(miles) || miles < 0) {
		throw new RangeError('miles must be a non-negative finite number');
	}
	const rounded = Math.round(miles * 10) / 10;
	return DELIVERY_TIERS.find((t) => rounded <= t.maxMiles) ?? null;
}
