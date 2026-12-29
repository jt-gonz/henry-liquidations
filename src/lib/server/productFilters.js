import { shelfBySlug } from '../constants/shop.js';
import { parseSearchTerms } from './searchTerms.js';

/**
 * Shared product-listing filter/sort logic, used by the shop page load,
 * the infinite-scroll API, and the homepage's product pool queries — kept
 * in one place so the "Washers & Dryers" rule, sort options, and search
 * clause can't drift out of sync between them.
 */

/** @type {Record<string, { col: 'created_at' | 'price', asc: boolean }>} */
export const SORT_OPTIONS = {
	newest: { col: 'created_at', asc: false },
	price_asc: { col: 'price', asc: true },
	price_desc: { col: 'price', asc: false }
};

/**
 * Washers & dryers aren't a real subcategory — there's no dedicated
 * `categories` row for them, so the quick filter/homepage spotlight both
 * detect them by name within Appliances. Single source of truth for that
 * rule.
 */
export const WASHER_DRYER_FILTER = {
	category: 'APPLIANCES',
	nameIlike: ['washer', 'dryer']
};

// Re-exported for server-side callers already importing from this file
// (sitemap.xml, admin/categories) — the canonical definition lives in
// $lib/constants/shop.js since that path is also importable client-side,
// unlike this $lib/server/ module.
export { WASHER_DRYER_SLUG } from '../constants/shop.js';

/**
 * Escapes a value for safe interpolation into a raw PostgREST `.or()`
 * filter string. Without this, a search term containing a comma, period,
 * or parenthesis would be parsed as extra filter syntax instead of a
 * literal value — wrapping in double quotes (with internal backslashes/
 * quotes escaped) is the escaping PostgREST itself expects there.
 * @param {string} value
 */
function escapeOrValue(value) {
	return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Normalizes the shop/products-API filter params from a URLSearchParams
 * into one consistent shape.
 * @param {URLSearchParams} searchParams
 */
export function parseProductFilters(searchParams) {
	const category = searchParams.get('category') ?? '';
	const minPrice = searchParams.get('minPrice') ?? '';
	const maxPrice = searchParams.get('maxPrice') ?? '';
	const inStock = searchParams.get('inStock') ?? 'true';
	const search = searchParams.get('search')?.trim() ?? '';
	const washerDryer = searchParams.get('washerDryer') === 'true';
	const shelf = shelfBySlug(searchParams.get('shelf'))?.slug ?? '';
	const sortParam = searchParams.get('sort') ?? 'newest';
	const sort = SORT_OPTIONS[sortParam] ? sortParam : 'newest';

	return { category, minPrice, maxPrice, inStock, search, washerDryer, shelf, sort };
}

/** Query params that mark a visit from a Google Ads click. */
const AD_CLICK_PARAMS = ['gclid', 'gbraid', 'wbraid', 'gad_source'];

/**
 * The sort for a shop page nobody has sorted yet. Our ads run on searches like
 * "cheap washer and dryer", so an ad click on an appliance page starts with the
 * lowest price. Changing any filter drops the ad params from the address, so a
 * shopper who then picks "Newest" gets it.
 *
 * @param {URLSearchParams} searchParams
 * @param {{ category?: string, washerDryer?: boolean, shelf?: string, sort: string }} filters
 */
export function landingSort(searchParams, filters) {
	const isAppliancePage =
		!!filters.washerDryer || !!filters.shelf || filters.category === 'APPLIANCES';
	const fromAd = AD_CLICK_PARAMS.some((name) => searchParams.has(name));
	return isAppliancePage && fromAd && !searchParams.has('sort') ? 'price_asc' : filters.sort;
}

/**
 * Applies category/washerDryer/price/search filters and sort order to a
 * Supabase `products` query. Stops short of `.limit()`/`.range()`/cursor
 * handling so each caller (page load = plain limit, API = cursor + limit,
 * homepage pools = larger over-fetch limit) stays in control of its own
 * pagination shape.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{
 *   category?: string, minPrice?: string, maxPrice?: string,
 *   inStock?: string, search?: string, washerDryer?: boolean, shelf?: string, sort?: string
 * }} filters
 * @param {{ select?: string, count?: boolean }} [options] Override the
 *   selected columns, or skip the exact total count (which makes Postgres
 *   count every matching row) when the caller doesn't show a total.
 */
export function buildProductQuery(client, filters = {}, options = {}) {
	const { col: sortCol, asc: sortAsc } = SORT_OPTIONS[filters.sort ?? ''] ?? SORT_OPTIONS.newest;

	// Join each product's set (if it has one) so a listing card can link
	// to the set's own page and show an "N options" badge, without an
	// extra query per card.
	const countOption =
		options.count === false ? undefined : { count: /** @type {const} */ ('exact') };
	let query = client
		.from('products')
		.select('*, product_sets(slug, name, member_count, min_price)', countOption);
	if (options.select) {
		// Builders are lazy (nothing is sent until awaited), so swapping in a
		// narrower select here costs nothing. Cast keeps the default query's
		// row type for the filter chain below.
		query = /** @type {typeof query} */ (
			/** @type {unknown} */ (client.from('products').select(options.select, countOption))
		);
	}

	// A set's members would otherwise each show up as their own grid
	// card — the exact "duplicate-looking items from the same set"
	// problem product_sets exists to fix. Only the one flagged member
	// per set appears in browse/category grids. Search is deliberately
	// exempted: finding "nightstand" should surface that exact piece
	// (pre-selected on its set's page), not just whichever piece
	// happens to be the set's default card.
	if (!filters.search) {
		query = query.eq('is_primary_listing', true);
	}

	if (filters.inStock === 'true') {
		query = query.eq('in_stock', true);
	} else if (filters.inStock === 'false') {
		query = query.eq('in_stock', false);
	}

	const shelf = shelfBySlug(filters.shelf);
	if (filters.washerDryer) {
		query = query
			.eq('category', WASHER_DRYER_FILTER.category)
			.or(WASHER_DRYER_FILTER.nameIlike.map((term) => `name.ilike.%${term}%`).join(','));
	} else if (shelf) {
		query = query
			.eq('category', 'APPLIANCES')
			.filter('name', 'imatch', shelf.pattern)
			.not('name', 'ilike', '%microwave%');
	} else if (filters.category) {
		const cats = filters.category
			.split(',')
			.map((c) => c.trim())
			.filter(Boolean);
		if (cats.length === 1) {
			query = query.eq('category', cats[0]);
		} else if (cats.length > 1) {
			query = query.in('category', cats);
		}
	}

	if (filters.minPrice) {
		const min = Number(filters.minPrice);
		if (!isNaN(min)) query = query.gte('price', min);
	}
	if (filters.maxPrice) {
		const max = Number(filters.maxPrice);
		if (!isNaN(max)) query = query.lte('price', max);
	}

	if (filters.search && filters.search.length > 0) {
		// AND across the query's words, OR across each word's synonyms and
		// columns (see searchTerms.js). Each .or() call is its own AND'd
		// condition, so word order doesn't matter.
		const groups = parseSearchTerms(filters.search);

		// Nothing searchable (only filler or punctuation): match nothing
		// rather than the whole catalog.
		if (groups.length === 0) query = query.in('id', []);

		for (const { pattern, inDescription, category } of groups) {
			const value = escapeOrValue(pattern);
			const conditions = [`name.imatch.${value}`];
			if (inDescription) conditions.push(`description.imatch.${value}`);
			// Category values are underscore-joined (LIVING_ROOMS), so their
			// patterns bound words with `_`, which `\m` treats as a letter.
			if (category) conditions.push(`category.imatch.${escapeOrValue(category)}`);
			query = query.or(conditions.join(','));
		}

		// A bundle's name is every one of its pieces strung together
		// ("King Bed Frame - Dresser - Mirror - Chest - Nightstand"), so
		// it incidentally matches a search for any single component word
		// — showing up as a second, same-image card right next to the
		// individual piece that's the actual relevant result. Bundles
		// are still fully discoverable (and purchasable) from their
		// set's own page; search is for finding one specific item.
		query = query.is('bundle_component_ids', null);
	}

	query = query.order(sortCol, { ascending: sortAsc }).order('id', { ascending: sortAsc });

	return { query, sortCol, sortAsc };
}
