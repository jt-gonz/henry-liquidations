/**
 * Shared between client components and server code (unlike
 * src/lib/server/productFilters.js, which can't be imported client-side) —
 * washers & dryers have no `categories` row, so this is the single
 * reserved URL slug for their /shop/{slug} landing page.
 */
export const WASHER_DRYER_SLUG = 'washers-dryers';

/**
 * Appliance kinds with a landing page of their own. Like washers & dryers they
 * have no `categories` row: a page lists the appliances whose name matches
 * `pattern` (a Postgres regex for `~*`). `searches` are the words that mean
 * the whole kind, so /shop/appliances?search=refrigerator (a Google Ads
 * landing page) can carry the same heading.
 */
export const APPLIANCE_SHELVES = [
	{
		slug: 'refrigerators',
		label: 'Refrigerators',
		pattern: '\\m(fridges?|refrigerators?)\\M',
		searches: ['fridge', 'fridges', 'refrigerator', 'refrigerators'],
		description:
			"Used and scratch and dent refrigerators at liquidation prices in Lafayette, IN. See what's in stock, pick up free or get delivery."
	},
	{
		slug: 'stoves',
		label: 'Stoves',
		pattern: '\\m(stoves?|ovens?|ranges?|cooktops?)\\M',
		searches: ['stove', 'stoves', 'range', 'ranges', 'oven', 'ovens'],
		description:
			"Gas and electric stoves, used and scratch and dent, at liquidation prices in Lafayette, IN. See what's in stock, pick up free or get delivery."
	}
];

/** @param {string | null | undefined} slug */
export const shelfBySlug = (slug) => APPLIANCE_SHELVES.find((s) => s.slug === slug) ?? null;

/** @param {string | null | undefined} search */
export const shelfBySearch = (search) =>
	APPLIANCE_SHELVES.find((s) => s.searches.includes((search ?? '').trim().toLowerCase())) ?? null;

/**
 * Pages under /shop that exist without a `categories` row, in menu order. A
 * real category can't use their slugs.
 */
export const BUILT_IN_SHELVES = [
	{ slug: WASHER_DRYER_SLUG, label: 'Washers & Dryers' },
	...APPLIANCE_SHELVES.map(({ slug, label }) => ({ slug, label }))
];
