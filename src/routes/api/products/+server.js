import { json } from '@sveltejs/kit';
import { supabase } from '$lib/server/supabase.js';
import { withComputedStock } from '$lib/server/stock.js';
import { parseProductFilters, buildProductQuery } from '$lib/server/productFilters.js';
import { hasReliableImage, leadWithWholeSet } from '$lib/server/productImages.js';
import { getActiveCategories } from '$lib/server/categories.js';

/**
 * GET /api/products?limit=12&cursor=<sortValue>|<id>&category=Living+Room&minPrice=10&maxPrice=500&inStock=true&search=sofa&sort=newest&washerDryer=true
 *
 * Returns a paginated list of products using cursor-based pagination.
 * Cursor format: "<sort column value>|<id>" — both from the last item of the previous page,
 * where the sort column depends on the active `sort` param (created_at for "newest", price otherwise).
 *
 * `suggest=1` returns a slim result for the search box's as-you-type
 * suggestions: only the fields a suggestion row shows, with no total
 * count, stock recomputation or category labels — each of those is an
 * extra database cost the dropdown never uses.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ url }) {
	const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') ?? '12', 10)));

	if (url.searchParams.get('suggest') === '1') {
		return suggest(url, limit);
	}

	const cursor = url.searchParams.get('cursor');
	const filters = parseProductFilters(url.searchParams);
	// Only the first page needs a total (the shop page shows it from its own
	// server load); skipping the exact count on later pages saves Postgres
	// from counting every matching row on each scroll.
	const {
		query: baseQuery,
		sortCol,
		sortAsc
	} = buildProductQuery(supabase, filters, {
		count: !cursor
	});
	let query = baseQuery;

	// ── Cursor-based pagination ─────────────────────────────
	if (cursor) {
		const separatorIndex = cursor.lastIndexOf('|');
		const cursorValue = separatorIndex >= 0 ? cursor.slice(0, separatorIndex) : '';
		const cursorId = separatorIndex >= 0 ? cursor.slice(separatorIndex + 1) : '';

		// Sorting by price means the cursor value must be numeric — reject
		// malformed cursors rather than interpolating untrusted input.
		const isValidCursorValue =
			sortCol === 'price' ? cursorValue !== '' && !isNaN(Number(cursorValue)) : cursorValue !== '';

		if (isValidCursorValue && cursorId) {
			const cmp = sortAsc ? 'gt' : 'lt';
			query = query.or(
				`${sortCol}.${cmp}.${cursorValue},and(${sortCol}.eq.${cursorValue},id.${cmp}.${cursorId})`
			);
		}
	}

	query = query.limit(limit);

	// Categories don't depend on the product results, so fetch them
	// alongside the products query rather than after it.
	const [{ data, error, count }, categories] = await Promise.all([query, getActiveCategories()]);

	if (error) {
		console.error('Products API error:', error.message);
		return json(
			{ products: [], limit, total: 0, hasMore: false, nextCursor: null },
			{ status: 500 }
		);
	}

	const rawProducts = data ?? [];
	const total = cursor ? null : (count ?? 0);

	// Recompute live, bundle-aware stock (see src/lib/server/stock.js)
	const products = await withComputedStock(supabase, rawProducts);

	const categoryMap = new Map(categories.map((cat) => [cat.value, cat.label]));

	// Add category labels to products
	const productsWithLabels = products.map((product) => ({
		...leadWithWholeSet(product, { card: !filters.search }),
		categoryLabel: categoryMap.get(product.category) || product.category
	}));

	// Build the next cursor from the last item
	/** @type {string | null} */
	let nextCursor = null;
	if (productsWithLabels.length === limit) {
		const last = /** @type {any} */ (productsWithLabels[productsWithLabels.length - 1]);
		nextCursor = `${last[sortCol]}|${last.id}`;
	}

	// Push products with a broken/missing image toward the end of this page
	// only — doesn't affect which items land on which page (cursor above is
	// already computed from the real DB order), just their order within it.
	productsWithLabels.sort((a, b) => Number(hasReliableImage(b)) - Number(hasReliableImage(a)));

	return json({ products: productsWithLabels, limit, total, hasMore: !!nextCursor, nextCursor });
}

/**
 * Search-box suggestions: same matching rules as the shop search (via
 * buildProductQuery), but selecting only what a suggestion row needs.
 * @param {URL} url
 * @param {number} limit
 */
async function suggest(url, limit) {
	const filters = parseProductFilters(url.searchParams);
	if (!filters.search) return json({ products: [] });

	const { query } = buildProductQuery(supabase, filters, {
		// category tells the dropdown whether a real appliance is listed.
		select: 'id, name, slug, price, image_url, category',
		count: false
	});
	const { data, error } = await query.limit(limit);

	if (error) {
		console.error('Products suggest error:', error.message);
		return json({ products: [] }, { status: 500 });
	}

	const products = [...(data ?? [])].sort(
		(a, b) => Number(hasReliableImage(b)) - Number(hasReliableImage(a))
	);
	// An empty dropdown offers these as somewhere else to go.
	if (products.length === 0) {
		const categories = await getActiveCategories();
		return json({ products, categories: categories.map(({ label, slug }) => ({ label, slug })) });
	}
	return json({ products });
}
