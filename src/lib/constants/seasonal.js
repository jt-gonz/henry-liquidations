/**
 * Seasonal (holiday) theme. Turns itself on and off by date, in the store's
 * own time zone, so nothing has to be removed after the season.
 *
 * To switch it off early, set HOLIDAY_THEME_ENABLED to false.
 * To preview a season on another date, set HOLIDAY_THEME_FORCE to
 * 'christmas' or 'newyear' (leave null in production).
 */
export const HOLIDAY_THEME_ENABLED = true;

/** @type {null | 'christmas' | 'newyear'} */
export const HOLIDAY_THEME_FORCE = null;

const STORE_TIME_ZONE = 'America/Indiana/Indianapolis';

/**
 * Season windows as [month, day] (1-based, inclusive).
 * Christmas: Dec 1 – Dec 26. New Year: Dec 27 – Jan 6.
 */
const SEASONS = {
	christmas: { start: [12, 1], end: [12, 26] },
	newyear: { start: [12, 27], end: [1, 6] }
};

/**
 * @param {Date} [now]
 * @returns {{ month: number, day: number, year: number }}
 */
export function storeDate(now = new Date()) {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: STORE_TIME_ZONE,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	}).formatToParts(now);
	const get = (/** @type {string} */ type) =>
		Number(parts.find((p) => p.type === type)?.value ?? 0);
	return { month: get('month'), day: get('day'), year: get('year') };
}

/**
 * @param {number} month
 * @param {number} day
 * @param {{ start: number[], end: number[] }} window
 */
function inWindow(month, day, { start, end }) {
	const value = month * 100 + day;
	const from = start[0] * 100 + start[1];
	const to = end[0] * 100 + end[1];
	// Windows that wrap past Dec 31 (e.g. Dec 27 – Jan 6).
	return from <= to ? value >= from && value <= to : value >= from || value <= to;
}

/**
 * Which holiday theme is active right now, or null outside the season.
 * @param {Date} [now]
 * @returns {null | 'christmas' | 'newyear'}
 */
export function activeHoliday(now = new Date()) {
	if (!HOLIDAY_THEME_ENABLED) return null;
	if (HOLIDAY_THEME_FORCE) return HOLIDAY_THEME_FORCE;
	const { month, day } = storeDate(now);
	if (inWindow(month, day, SEASONS.christmas)) return 'christmas';
	if (inWindow(month, day, SEASONS.newyear)) return 'newyear';
	return null;
}

/**
 * The year a New Year's greeting should name: next year in late December,
 * this year in early January.
 * @param {Date} [now]
 */
export function newYearNumber(now = new Date()) {
	const { month, year } = storeDate(now);
	return month === 12 ? year + 1 : year;
}
