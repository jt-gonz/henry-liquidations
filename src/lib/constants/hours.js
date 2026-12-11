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
