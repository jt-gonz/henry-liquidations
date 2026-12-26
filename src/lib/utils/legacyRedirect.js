import { BUILT_IN_SHELVES, WASHER_DRYER_SLUG } from '../constants/shop.js';

/** First match wins. */
const RULES = [
	{ slug: WASHER_DRYER_SLUG, words: ['washer', 'dryer', 'laundry'] },
	{ slug: 'bedrooms', words: ['bed', 'bedroom', 'dresser', 'nightstand'] },
	{ slug: 'living-rooms', words: ['sofa', 'sectional', 'recliner', 'loveseat', 'living'] },
	{ slug: 'refrigerators', words: ['fridge', 'refrigerator'] },
	{ slug: 'stoves', words: ['stove', 'range', 'oven'] },
	{ slug: 'appliances', words: ['appliance'] }
];

/**
 * Where an old product or category URL should land, matched on whole slug
 * words (singular or plural).
 * @param {string} slug
 * @param {(string | null)[]} [liveSlugs] Active category slugs; an inactive
 *   category would 404, so it falls back to /shop.
 */
export function legacyShopPath(slug, liveSlugs) {
	const words = slug
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.flatMap((w) => [w, w.replace(/s$/, '')]);
	const match = RULES.find((rule) => rule.words.some((w) => words.includes(w)));
	if (!match) return '/shop';
	// Built-in shelves have no category row; their pages always exist.
	const builtIn = BUILT_IN_SHELVES.some((s) => s.slug === match.slug);
	if (!builtIn && liveSlugs && !liveSlugs.includes(match.slug)) {
		return '/shop';
	}
	return `/shop/${match.slug}`;
}
