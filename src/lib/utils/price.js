/** @param {number | string} value */
export function formatPrice(value) {
	return Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/**
 * Dollars and cents apart, for the price tag's raised cents.
 * @param {number | string} value
 * @returns {{ dollars: string, cents: string }}
 */
export function priceParts(value) {
	const [dollars, cents] = formatPrice(value).split('.');
	return { dollars, cents };
}
