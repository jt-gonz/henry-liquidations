/**
 * Stripe Tax settings for the hosted checkout, and the tax recorded on an
 * order. Kept free of SvelteKit imports so it can be unit tested.
 */

/**
 * Stripe product tax codes. Indiana taxes delivery charges but not separately
 * stated installation done after delivery (Indiana DOR Sales Tax Information
 * Bulletin 92, https://secure.in.gov/dor/files/reference/sib92.pdf). Stripe
 * Tax only charges tax in states with an active registration, so it adds $0
 * until Indiana is added there.
 */
export const TAX_CODES = {
	goods: 'txcd_99999999', // General tangible goods
	delivery: 'txcd_92010001', // Shipping
	setup: 'txcd_20020018' // Installation of tangible personal property
};

/**
 * Stripe customer for an in-store pickup checkout. The sale happens at the
 * store, but Checkout would otherwise tax by the shopper's billing address. It
 * uses an existing customer's saved shipping address when it does not collect
 * one (https://docs.stripe.com/tax/checkout/page).
 */
export function pickupCustomerParams() {
	return {
		shipping: {
			name: "Henry's Liquidation Store (in-store pickup)",
			address: {
				line1: '1355 Sagamore Pkwy N',
				city: 'Lafayette',
				state: 'IN',
				postal_code: '47904',
				country: 'US'
			}
		},
		description: 'In-store pickup checkout'
	};
}

/**
 * Sales tax Stripe charged on a Checkout Session, in dollars (0 when none).
 * @param {any} session
 * @returns {number}
 */
export function salesTaxCharged(session) {
	const cents = session?.total_details?.amount_tax;
	return Number.isInteger(cents) && cents > 0 ? cents / 100 : 0;
}
