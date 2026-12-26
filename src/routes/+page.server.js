import { supabase } from '$lib/server/supabase.js';
import { withComputedStock } from '$lib/server/stock.js';
import { buildProductQuery } from '$lib/server/productFilters.js';
import { leadWithWholeSet, prioritizeImages } from '$lib/server/productImages.js';
import { getActiveCategories } from '$lib/server/categories.js';

const NEW_ARRIVALS_LIMIT = 8;
const WASHER_DRYER_LIMIT = 8;
const KITCHEN_LIMIT = 8;

// Listings whose first photo works as a large home page picture, best first.
// If all of them are sold or removed, the newest listing with a photo is used.
const WASHER_PHOTOS = [
	'speed-queen-heavy-duty-electric-washer-and-dryer-set-aws17nw',
	'whirlpool-electric-washer-and-dryer-set-wed4950hw',
	'lg-top-load-electric-washer-and-dryer-set-wt1201cv'
];
const BEDROOM_PHOTOS = ['b205-qdm-queen-bed-dresser-mirror'];

/**
 * @param {any[]} products
 * @param {string[]} preferred
 */
function pickPhoto(products, preferred) {
	const pick =
		preferred.map((slug) => products.find((p) => p.slug === slug)).find(Boolean) ??
		prioritizeImages(products, 1)[0];
	return pick ? (leadWithWholeSet(pick, { card: true }).image_url?.[0] ?? null) : null;
}

/** @param {any[]} products */
const lowestPrice = (products) =>
	products.length ? Math.min(...products.map((p) => Number(p.price))) : null;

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

	const { query: applianceQuery } = buildProductQuery(
		supabase,
		{ inStock: 'true', sort: 'price_asc', category: 'APPLIANCES' },
		{ count: false }
	);

	const { query: bedroomQuery } = buildProductQuery(
		supabase,
		{ inStock: 'true', sort: 'newest', category: 'BEDROOMS' },
		{ select: 'slug, image_url', count: false }
	);
	const { query: livingRoomQuery } = buildProductQuery(
		supabase,
		{ inStock: 'true', sort: 'newest', category: 'LIVING_ROOMS' },
		{ select: 'slug, image_url', count: false }
	);

	// Independent reads — fetch concurrently instead of one-at-a-time.
	const [
		{ data: quotes, error: quotesError },
		{ data: newArrivalsPool, error: newArrivalsError },
		categories,
		{ data: washerDryerPool, error: washerDryerError },
		{ data: appliancePool, error: applianceError },
		{ data: bedrooms },
		{ data: livingRooms },
		{ data: cheapestFurniture }
	] = await Promise.all([
		supabase.from('quotes').select('*').order('created_at', { ascending: false }).limit(3),
		// Fetch a larger pool than needed so products with a broken/missing
		// image can be pushed to the back rather than shrinking the section.
		newArrivalsQuery.limit(NEW_ARRIVALS_LIMIT * 3),
		getActiveCategories(),
		washerDryerQuery.limit(WASHER_DRYER_LIMIT * 5),
		applianceQuery.limit(100),
		bedroomQuery.limit(40),
		livingRoomQuery.limit(12),
		// Every piece counts here, not only the one card shown per set.
		supabase
			.from('products')
			.select('price')
			.in('category', ['BEDROOMS', 'LIVING_ROOMS'])
			.eq('in_stock', true)
			.order('price', { ascending: true })
			.limit(1)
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

	if (applianceError) {
		console.error('Failed to load fridges and stoves:', applianceError.message);
	}

	// The name match on "washer" also catches dishwashers.
	const washerDryerStock = (await withComputedStock(supabase, washerDryerPool ?? [])).filter(
		(p) => p.in_stock && !/dish\s*washer/i.test(p.name)
	);
	const washerDryers = prioritizeImages(washerDryerStock, WASHER_DRYER_LIMIT).sort(
		(a, b) => Number(a.price) - Number(b.price)
	);

	// Half fridges and half stoves, so neither crowds out the other.
	const kitchenStock = prioritizeImages(
		(await withComputedStock(supabase, appliancePool ?? [])).filter((p) => p.in_stock),
		100
	);
	const fridges = kitchenStock.filter((p) => /\b(fridge|refrigerator)/i.test(p.name));
	const stoves = kitchenStock.filter((p) => /\b(stove|range|oven)\b/i.test(p.name));
	const stoveCount = Math.max(KITCHEN_LIMIT / 2, KITCHEN_LIMIT - fridges.length);
	const shownStoves = stoves.slice(0, stoveCount);
	const kitchen = [...fridges.slice(0, KITCHEN_LIMIT - shownStoves.length), ...shownStoves];

	const shownIds = new Set([...washerDryers, ...kitchen].map((p) => p.id));

	const newArrivalsPicked = prioritizeImages(
		(newArrivalsPool ?? []).filter((p) => !shownIds.has(p.id)),
		NEW_ARRIVALS_LIMIT
	);
	const newArrivals = await withComputedStock(supabase, newArrivalsPicked);

	const categoryMap = new Map((categories ?? []).map((cat) => [cat.value, cat.label]));

	/** @param {any[]} products */
	const withLabels = (products) =>
		(products ?? []).map((product) => ({
			...leadWithWholeSet(product, { card: true }),
			categoryLabel: categoryMap.get(product.category) || product.category
		}));

	return {
		quotes: quotes ?? [],
		photos: {
			washers: pickPhoto(washerDryerStock, WASHER_PHOTOS),
			bedrooms: pickPhoto(bedrooms ?? [], BEDROOM_PHOTOS),
			livingRooms: pickPhoto(livingRooms ?? [], [])
		},
		washerDryerFrom: lowestPrice(washerDryerStock),
		furnitureFrom: cheapestFurniture?.[0] ? Number(cheapestFurniture[0].price) : null,
		/** @type {Record<string, number | null>} By shelf slug. */
		shelfFrom: { refrigerators: lowestPrice(fridges), stoves: lowestPrice(stoves) },
		washerDryers: withLabels(washerDryers),
		kitchen: withLabels(kitchen),
		newArrivals: withLabels(newArrivals),
		canonicalUrl: `${url.origin}/`
	};
}
