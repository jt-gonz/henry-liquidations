/**
 * Normalise customer ZIP input to a 5-digit ZIP, or null when invalid.
 * Accepts "47904", "47904-1234", "479041234" and "47904 1234" (ZIP+4); only
 * the first 5 digits are used, matching checkout's shipping lookup.
 * Anything that is not a string (numbers, objects, arrays, null) is invalid,
 * so odd JSON payloads can never throw here.
 *
 * @param {unknown} input
 * @returns {string | null}
 */
export function parseZip(input) {
	if (typeof input !== 'string') return null;
	const m = input.trim().match(/^(\d{5})(?:[-\s]?\d{4})?$/);
	return m ? m[1] : null;
}
