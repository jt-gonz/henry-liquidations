import { supabase } from '$lib/server/supabase.js';
import { withComputedStock } from '$lib/server/stock.js';
import { buildProductQuery } from '$lib/server/productFilters.js';
import { prioritizeImages } from '$lib/server/productImages.js';
import { getActiveCategories } from '$lib/server/categories.js';

const NEW_ARRIVALS_LIMIT = 8;
const WASHER_DRYER_LIMIT = 4;

/**
 * Load quotes + product highlights for the home page.
 *
 * @type {import('@sveltejs/kit').ServerLoad}
 */
export async function load({ url }) {
	const { query: newArrivalsQuery } = buildProductQuery(supabase, {
		inStock: 'true',
		sort: 'newest'
	});

	const { query: washerDryerQuery } = buildProductQuery(supabase, {
		inStock: 'true',
		sort: 'price_asc',
		washerDryer: true
	});

	// Independent reads — fetch concurrently instead of one-at-a-time.
	const [
		{ data: quotes, error: quotesError },
		{ data: newArrivalsPool, error: newArrivalsError },
		categories,
		{ data: washerDryerPool, error: washerDryerError }
	] = await Promise.all([
		supabase.from('quotes').select('*').order('created_at', { ascending: false }).limit(6),
		// Fetch a larger pool than needed so products with a broken/missing
		// image can be pushed to the back rather than shrinking the section.
		newArrivalsQuery.limit(NEW_ARRIVALS_LIMIT * 3),
		// Active categories also drive the homepage "Shop by category" tiles.
		getActiveCategories(),
		washerDryerQuery.limit(WASHER_DRYER_LIMIT * 5)
	]);

	if (quotesError) {
		console.error('Failed to load quotes:', quotesError.message);
	}
	if (newArrivalsError) {
		console.error('Failed to load new arrivals:', newArrivalsError.message);
	}

	if (washerDryerError) {
		console.error('Failed to load washers and dryers:', washerDryerError.message);
	}

	// The name match on "washer" also catches dishwashers.
	const washerDryerStock = (await withComputedStock(supabase, washerDryerPool ?? [])).filter(
		(p) => p.in_stock && !/dish\s*washer/i.test(p.name)
	);
	const washerDryers = prioritizeImages(washerDryerStock, WASHER_DRYER_LIMIT).sort(
		(a, b) => Number(a.price) - Number(b.price)
	);
	const shownIds = new Set(washerDryers.map((p) => p.id));

	const newArrivalsPicked = prioritizeImages(
		(newArrivalsPool ?? []).filter((p) => !shownIds.has(p.id)),
		NEW_ARRIVALS_LIMIT
	);
	const newArrivals = await withComputedStock(supabase, newArrivalsPicked);

	const categoryMap = new Map((categories ?? []).map((cat) => [cat.value, cat.label]));

	/** @param {any[]} products */
	const withLabels = (products) =>
		(products ?? []).map((product) => ({
			...product,
			categoryLabel: categoryMap.get(product.category) || product.category
		}));

	return {
		quotes: quotes ?? [],
		washerDryers: withLabels(washerDryers),
		newArrivals: withLabels(newArrivals),
		// Slim list for the category tiles (no duplicate product grid).
		categories: (categories ?? [])
			.filter((c) => c.slug)
			.map((c) => ({ value: c.value, slug: c.slug, label: c.label })),
		canonicalUrl: `${url.origin}/`
	};
}
