import { storeDate } from './seasonal.js';

/**
 * Store hours, confirmed from the Google Business listing. Single source for
 * the homepage Visit section, the LocalBusiness JSON-LD and the shipping
 * policy pickup hours.
 */
export const STORE_HOURS = [
	{
		days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
		label: 'Monday – Thursday',
		opens: '10:00',
		closes: '19:00',
		display: '10 AM – 7 PM'
	},
	{
		days: ['Friday', 'Saturday'],
		label: 'Friday – Saturday',
		opens: '10:00',
		closes: '20:00',
		display: '10 AM – 8 PM'
	},
	{
		days: ['Sunday'],
		label: 'Sunday',
		opens: '10:00',
		closes: '18:00',
		display: '10 AM – 6 PM'
	}
];

/** schema.org openingHoursSpecification built from STORE_HOURS. */
export const OPENING_HOURS_SPEC = STORE_HOURS.map((h) => ({
	'@type': 'OpeningHoursSpecification',
	dayOfWeek: h.days.length === 1 ? h.days[0] : h.days,
	opens: h.opens,
	closes: h.closes
}));

/**
 * @typedef {{ date: string, label: string, closed?: true, opens?: string, closes?: string, display?: string }} HolidayEntry
 */

// Confirmed by the owner on Dec 23, 2026: regular hours on every holiday.
// Update this each year, e.g. { date: 'YYYY-MM-DD', label: 'Name of day', closed: true }.
/** @type {HolidayEntry[]} */
export const HOLIDAY_HOURS = [
	{ date: '2026-12-24', label: 'Christmas Eve', opens: '10:00', closes: '19:00' },
	{ date: '2026-12-25', label: 'Christmas Day', opens: '10:00', closes: '20:00' },
	{ date: '2026-12-31', label: "New Year's Eve", opens: '10:00', closes: '19:00' },
	{ date: '2027-01-01', label: "New Year's Day", opens: '10:00', closes: '20:00' }
];

/**
 * Holiday notice state in the store's time zone. The season runs Dec 23 to Jan 2.
 * `upcoming` is every entry from today on; `season` is those within this season.
 * `confirmed` is whether this season has any entries, past ones included.
 * @param {Date} [now]
 * @param {HolidayEntry[]} [entries]
 */
export function holidayHoursStatus(now = new Date(), entries = HOLIDAY_HOURS) {
	const { year, month, day } = storeDate(now);
	const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
	const today = `${year}-${pad(month)}-${pad(day)}`;
	const inWindow = (month === 12 && day >= 23) || (month === 1 && day <= 2);
	const upcoming = entries
		.filter((e) => e.date >= today)
		.sort((a, b) => a.date.localeCompare(b.date));
	const seasonEnd = `${month === 12 ? year + 1 : year}-01-02`;
	const seasonStart = `${month === 12 ? year : year - 1}-12-23`;
	const confirmed = entries.some((e) => e.date >= seasonStart && e.date <= seasonEnd);
	const season = inWindow ? upcoming.filter((e) => e.date <= seasonEnd) : [];
	return { inWindow, upcoming, season, confirmed };
}

/**
 * schema.org specialOpeningHoursSpecification. Closed days use 00:00 to 00:00;
 * entries with only free-text `display` are left out.
 * @param {HolidayEntry[]} entries
 */
export function specialHoursSpec(entries) {
	return entries
		.filter((e) => e.closed || (e.opens && e.closes))
		.map((e) => ({
			'@type': 'OpeningHoursSpecification',
			validFrom: e.date,
			validThrough: e.date,
			opens: e.closed ? '00:00' : e.opens,
			closes: e.closed ? '00:00' : e.closes
		}));
}

/** @param {string} time 24-hour 'HH:MM' */
export function formatHour(time) {
	const [h, m] = time.split(':').map(Number);
	return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * Whether the store is open right now (store time), holiday entries included.
 * Returns null when a holiday entry has no usable hours to compare against.
 *
 * @param {Date} [now]
 * @param {HolidayEntry[]} [entries]
 * @returns {{ open: boolean, text: string, weekday: string } | null}
 */
export function openStatus(now = new Date(), entries = HOLIDAY_HOURS) {
	/** @param {Date} date */
	const dayInfo = (date) => {
		const { year, month, day } = storeDate(date);
		const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
		const weekday = date.toLocaleDateString('en-US', {
			timeZone: 'America/Indiana/Indianapolis',
			weekday: 'long'
		});
		const holiday = entries.find((e) => e.date === `${year}-${pad(month)}-${pad(day)}`);
		return { weekday, hours: holiday ?? STORE_HOURS.find((h) => h.days.includes(weekday)) };
	};

	const { weekday, hours } = dayInfo(now);
	const closed = !!(/** @type {HolidayEntry} */ (hours)?.closed);
	if (!closed && (!hours?.opens || !hours?.closes)) return null;

	const time = now.toLocaleTimeString('en-GB', {
		timeZone: 'America/Indiana/Indianapolis',
		hour: '2-digit',
		minute: '2-digit'
	});
	if (!closed && hours?.opens && hours?.closes) {
		if (time < hours.opens) {
			return { open: false, text: `Opens today at ${formatHour(hours.opens)}`, weekday };
		}
		if (time < hours.closes) {
			return { open: true, text: `Open today until ${formatHour(hours.closes)}`, weekday };
		}
	}

	const next = dayInfo(new Date(now.getTime() + 24 * 60 * 60 * 1000)).hours;
	const opensTomorrow = !(/** @type {HolidayEntry} */ (next)?.closed) && next?.opens;
	return {
		open: false,
		text: opensTomorrow
			? `Closed now, opens tomorrow at ${formatHour(opensTomorrow)}`
			: 'Closed now',
		weekday
	};
}
