const EARTH_RADIUS_MILES = 3958.7613;

/** @param {number} deg */
const toRad = (deg) => (deg * Math.PI) / 180;

/**
 * Great-circle (haversine) distance in miles between two lat/lng points.
 * Straight-line only: real driving distance is longer.
 *
 * @param {{ latitude: number, longitude: number }} a
 * @param {{ latitude: number, longitude: number }} b
 */
export function haversineMiles(a, b) {
	const dLat = toRad(b.latitude - a.latitude);
	const dLon = toRad(b.longitude - a.longitude);
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
	return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}
