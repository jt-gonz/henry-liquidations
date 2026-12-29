import { error, redirect } from '@sveltejs/kit';
import { supabase, supabaseAdmin } from '$lib/server/supabase.js';
import { withComputedStock } from '$lib/server/stock.js';
import {
	parseProductFilters,
	buildProductQuery,
	landingSort,
	WASHER_DRYER_SLUG
} from '$lib/server/productFilters.js';
import { shelfBySearch, shelfBySlug } from '$lib/constants/shop.js';
import { hasReliableImage, leadWithWholeSet } from '$lib/server/productImages.js';
import { getActiveCategories } from '$lib/server/categories.js';
import { runAfterResponse } from '$lib/server/background.js';

const PAGE_SIZE = 12;
const SITE_NAME = "Henry's Liquidation Store";

/**
 * Category URLs from before the storefront adopted the supplier's own
 * taxonomy (see supabase/migrations/021_supplier_category_taxonomy.sql).
 * These were in the sitemap, so they redirect to their nearest live
 * equivalent rather than 404-ing. A target that no longer exists — or
 * has no stock yet, so it isn't an active category — falls back to the
 * full catalog, which is still a useful place to land.
 *
 * @type {Record<string, string | null>}
 */
const LEGACY_CATEGORY_SLUGS = {
	'bedroom-collection': 'bedrooms',
	'living-room-collection': 'living-rooms',
	'dining-collection': 'dining-rooms',
	'occasional-collection': 'occasional',
	'accents-collection': 'accents-tv-stands',
	'recliner-collection': 'living-rooms',
	'accessories-collection': 'supplies',
	'office-collection': null,
	'outdoor-collection': null
};

/**
 * Load the first batch of products for the shop page. Supports filters via
 * URL search params, plus an optional `/shop/{category}` path segment that
 * resolves to a real, server-rendered, individually-titled category
 * landing page (better for SEO than query-param-only filtering).
 *
 * @type {import('@sveltejs/kit').ServerLoad}
 */
export async function load({ url, params, cookies }) {
	const categories = await getActiveCategories();

	// ── Legacy query-param links (?category=X, ?washerDryer=true) 301 to
	// the equivalent path-based URL, consolidating any existing link
	// equity / indexed URLs onto the new canonical location.
	const legacyCategoryValue = url.searchParams.get('category');
	const legacyWasherDryer = url.searchParams.get('washerDryer') === 'true';
	if (!params.category && (legacyCategoryValue || legacyWasherDryer)) {
		const remaining = new URLSearchParams(url.searchParams);
		remaining.delete('category');
		remaining.delete('washerDryer');
		const qs = remaining.toString();
		const targetSlug = legacyWasherDryer
			? WASHER_DRYER_SLUG
			: (categories.find((c) => c.value === legacyCategoryValue)?.slug ?? null);
		if (targetSlug) {
			throw redirect(301, `/shop/${targetSlug}${qs ? '?' + qs : ''}`);
		}
	}

	// ── Resolve the category from the path segment ────────────
	let categoryRow = null;
	let washerDryer = false;
	const shelf = shelfBySlug(params.category);
	if (params.category === WASHER_DRYER_SLUG) {
		washerDryer = true;
	} else if (params.category && !shelf) {
		categoryRow = categories.find((c) => c.slug === params.category) ?? null;

		if (!categoryRow && params.category in LEGACY_CATEGORY_SLUGS) {
			const target = LEGACY_CATEGORY_SLUGS[params.category];
			const live = target ? categories.find((c) => c.slug === target) : null;
			const qs = url.search;
			throw redirect(301, live ? `/shop/${live.slug}${qs}` : `/shop${qs}`);
		}

		if (!categoryRow) throw error(404, 'Category not found');
	}

	const filters = parseProductFilters(url.searchParams);
	filters.category = categoryRow?.value ?? '';
	filters.washerDryer = washerDryer;
	filters.shelf = shelf?.slug ?? '';
	filters.sort = landingSort(url.searchParams, filters);

	// /shop/appliances?search=refrigerator is the refrigerators page under
	// another address (Google Ads sends people there), so it says so too.
	const headingShelf =
		shelf ?? (categoryRow?.value === 'APPLIANCES' ? shelfBySearch(filters.search) : null);

	const { query, sortCol } = buildProductQuery(supabase, filters);
	const { data, error: queryError, count } = await query.limit(PAGE_SIZE);

	const categoryMap = new Map(categories.map((cat) => [cat.value, cat.label]));

	const seoMeta = () => {
		if (headingShelf) {
			return {
				pageTitle: `${headingShelf.label} in Lafayette, IN | ${SITE_NAME}`,
				pageDescription: headingShelf.description
			};
		}
		if (categoryRow) {
			return {
				pageTitle:
					categoryRow.value === 'APPLIANCES'
						? `Used Appliances in Lafayette, IN | ${SITE_NAME}`
						: `${categoryRow.label} | ${SITE_NAME}`,
				pageDescription:
					categoryRow.value === 'APPLIANCES'
						? 'Used and scratch and dent fridges, stoves, washers and dryers at liquidation prices in Lafayette, IN.'
						: `Shop ${categoryRow.label} at liquidation prices.`
			};
		}
		if (washerDryer) {
			return {
				pageTitle: `Used Washers & Dryers in Lafayette, IN | ${SITE_NAME}`,
				pageDescription:
					'Used washers and dryers, fixed and inspected before sale, at liquidation prices in Lafayette, IN.'
			};
		}
		return {
			pageTitle: `Shop Collection | ${SITE_NAME}`,
			pageDescription:
				'Browse our full collection of liquidation furniture and appliances, including washers and dryers. Filter by category, price, and availability.'
		};
	};

	const { pageTitle, pageDescription } = seoMeta();
	const canonicalSlug = headingShelf?.slug ?? params.category;
	const canonicalUrl = `${url.origin}/shop${canonicalSlug ? '/' + canonicalSlug : ''}`;

	if (queryError) {
		console.error('Shop page load error:', queryError.message);
		return {
			products: [],
			total: 0,
			hasMore: false,
			nextCursor: null,
			filters,
			categorySlug: params.category ?? '',
			categories,
			heading: headingShelf?.label ?? null,
			pageTitle,
			pageDescription,
			canonicalUrl
		};
	}

	const rawProducts = data ?? [];
	const total = count ?? 0;

	// Best-effort: log the search so zero-result terms can be reviewed later
	// (see the Design Signal Playbook). Runs after the response is sent —
	// runAfterResponse keeps the serverless function alive until the insert
	// finishes, so the shopper doesn't wait on it.
	// Crawlers request the literal placeholder from the homepage's SearchAction
	// schema; keep it out of the log.
	if (filters.search && filters.search !== '{search_term_string}') {
		runAfterResponse(
			supabaseAdmin
				.from('search_queries')
				.insert({
					term: filters.search,
					result_count: total,
					category: filters.category || null,
					visitor_id: cookies.get('vid') ?? null
				})
				.then(({ error: logError }) => {
					if (logError) console.error('Failed to log search query:', logError.message);
				}),
			'log search query'
		);
	}

	// Recompute live, bundle-aware stock (a bundle's stored in_stock can go
	// briefly stale between sales of its components — see src/lib/server/stock.js)
	const products = await withComputedStock(supabase, rawProducts);

	// Add category labels to products
	const productsWithLabels = /** @type {any[]} */ (products).map((product) => ({
		// Search finds single pieces, and those keep their own photo.
		...leadWithWholeSet(product, { card: !filters.search }),
		categoryLabel: categoryMap.get(product.category) || product.category
	}));

	/** @type {string | null} */
	let nextCursor = null;
	if (productsWithLabels.length === PAGE_SIZE) {
		const last = /** @type {any} */ (productsWithLabels[productsWithLabels.length - 1]);
		nextCursor = `${last[sortCol]}|${last.id}`;
	}

	// Push products with a broken/missing image toward the end of this page
	// only — doesn't affect which items land on which page (cursor above is
	// already computed from the real DB order), just their order within it.
	productsWithLabels.sort((a, b) => Number(hasReliableImage(b)) - Number(hasReliableImage(a)));

	return {
		products: productsWithLabels,
		total,
		hasMore: !!nextCursor,
		nextCursor,
		filters,
		categorySlug: params.category ?? '',
		categories,
		heading: headingShelf?.label ?? null,
		pageTitle,
		pageDescription,
		canonicalUrl
	};
}
