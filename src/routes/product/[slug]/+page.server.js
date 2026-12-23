import { error, redirect } from '@sveltejs/kit';
import { supabase } from '$lib/server/supabase.js';
import { withComputedStock } from '$lib/server/stock.js';
import { getActiveCategories } from '$lib/server/categories.js';
import { buildProductQuery } from '$lib/server/productFilters.js';
import { leadWithWholeSet, prioritizeImages } from '$lib/server/productImages.js';

const RELATED_LIMIT = 4;

/** @param {any} p */
const isWasherOrDryer = (p) =>
	p.category === 'APPLIANCES' && /washer|dryer/i.test(p.name) && !/dish\s*washer/i.test(p.name);

/**
 * In-stock items that could go in the related section. A failure only costs
 * that section, never the page.
 * @param {boolean} washerDryer
 * @param {string} category
 * @returns {Promise<any[]>}
 */
async function loadRelatedPool(washerDryer, category) {
	if (!washerDryer && !category) return [];
	try {
		const { query } = buildProductQuery(
			supabase,
			{ inStock: 'true', sort: 'newest', ...(washerDryer ? { washerDryer } : { category }) },
			{ count: false }
		);
		const [{ data, error: poolError }, categories] = await Promise.all([
			query.limit(12),
			getActiveCategories()
		]);
		if (poolError) throw new Error(poolError.message);
		const labels = new Map(categories.map((c) => [c.value, c.label]));
		return (await withComputedStock(supabase, data ?? []))
			.filter((p) => p.in_stock && !(washerDryer && /dish\s*washer/i.test(p.name)))
			.map((p) => ({
				...leadWithWholeSet(p, { card: true }),
				categoryLabel: labels.get(p.category) || p.category }));
	} catch (err) {
		console.error('Failed to load related products:', err instanceof Error ? err.message : err);
		return [];
	}
}

/**
 * Picks the related cards: never the current item or its set, washers and
 * dryers closest in price first, and working photos ahead of broken ones.
 * @param {any[]} pool
 * @param {any} current
 * @param {boolean} washerDryer
 */
function pickRelated(pool, current, washerDryer) {
	const others = pool.filter(
		(p) => p.id !== current.id && !(current.set_id && p.set_id === current.set_id)
	);
	if (washerDryer) {
		const gap = (/** @type {any} */ p) => Math.abs(Number(p.price) - Number(current.price));
		others.sort((a, b) => gap(a) - gap(b));
	}
	return prioritizeImages(others, RELATED_LIMIT);
}

/**
 * Of a set's members, picks a sensible default to show first: the
 * fullest pre-built bundle (most components) if one exists and is in
 * stock, otherwise the first individual piece — preferring one that's
 * actually in stock over one that isn't, so a visitor isn't greeted
 * with a sold-out item by default when an available one exists.
 * @param {any[]} members
 */
function pickDefaultMember(members) {
	const bundles = members
		.filter((m) => m.bundle_component_ids?.length)
		.sort((a, b) => b.bundle_component_ids.length - a.bundle_component_ids.length);
	const pieces = members.filter((m) => !m.bundle_component_ids?.length);

	const inStockBundle = bundles.find((m) => m.in_stock);
	if (inStockBundle) return inStockBundle;

	const inStockPiece = pieces.find((m) => m.in_stock);
	if (inStockPiece) return inStockPiece;

	return bundles[0] ?? pieces[0] ?? members[0];
}

/**
 * Loads either a product set (grouping every piece/bundle of one
 * physical furniture collection) or a single standalone product,
 * normalized to the same `members`/`selectedId` shape either way —
 * the page template only needs one code path, showing a piece/bundle
 * selector whenever `members.length > 1`.
 *
 * A URL for an individual piece that belongs to a set 301-redirects
 * to that set's page with `?item=<piece-slug>` so existing bookmarks/
 * indexed search results keep working and land pre-selected on the
 * exact item that was linked.
 *
 * @type {import('@sveltejs/kit').ServerLoad}
 */
export async function load({ params, url }) {
	const slug = params.slug ?? '';

	/** @param {string} category */
	async function loadCategory(category) {
		if (!category) return { categoryLabel: category, categorySlug: null };
		const match = (await getActiveCategories()).find((c) => c.value === category);
		return { categoryLabel: match?.label ?? category, categorySlug: match?.slug ?? null };
	}

	// ── 1. Is this a set's own slug, or a plain product's? ─────────
	// Both lookups are independent, so run them together instead of
	// waiting for the set lookup to miss before looking up the product.
	const [{ data: set }, { data: product, error: dbError }] = await Promise.all([
		supabase.from('product_sets').select('*').eq('slug', slug).maybeSingle(),
		supabase.from('products').select('*').eq('slug', slug).maybeSingle()
	]);

	if (set) {
		const { data: rawMembers, error: membersError } = await supabase
			.from('products')
			.select('*')
			.eq('set_id', set.id);

		if (membersError || !rawMembers?.length) {
			throw error(404, 'Product not found');
		}

		const washerDryer = rawMembers.some(isWasherOrDryer);
		const [members, category, pool] = await Promise.all([
			withComputedStock(supabase, rawMembers),
			loadCategory(set.category),
			loadRelatedPool(washerDryer, set.category)
		]);
		const itemParam = url.searchParams.get('item');
		const selected = members.find((m) => m.slug === itemParam) ?? pickDefaultMember(members);

		return {
			members: members.map((m) => leadWithWholeSet(m)),
			selectedId: selected.id,
			set,
			...category,
			related: pickRelated(pool, selected, washerDryer),
			relatedIsWasherDryer: washerDryer,
			canonicalUrl: `${url.origin}/product/${set.slug}`
		};
	}

	// ── 2. Plain product lookup (fetched above) ──────────────────────
	if (dbError || !product) {
		throw error(404, 'Product not found');
	}

	// ── 2a. Belongs to a set — redirect to the set's page, carrying
	// along which specific piece/bundle this link meant (this is also
	// exactly how search results for a specific piece land pre-selected
	// on that piece within the grouped page). ───────────────────────
	if (product.set_id) {
		const { data: ownerSet } = await supabase
			.from('product_sets')
			.select('slug')
			.eq('id', product.set_id)
			.maybeSingle();

		if (ownerSet) {
			const qs = new URLSearchParams(url.searchParams);
			qs.set('item', slug);
			throw redirect(301, `/product/${ownerSet.slug}?${qs.toString()}`);
		}
	}

	// ── 3. Standalone product with no set-mates — render exactly as a
	// normal single product always has. ─────────────────────────────
	const washerDryer = isWasherOrDryer(product);
	const [[withStock], category, pool] = await Promise.all([
		withComputedStock(supabase, [product]),
		loadCategory(product.category),
		loadRelatedPool(washerDryer, product.category)
	]);

	return {
		members: [leadWithWholeSet(withStock)],
		selectedId: withStock.id,
		set: null,
		...category,
		related: pickRelated(pool, withStock, washerDryer),
		relatedIsWasherDryer: washerDryer,
		canonicalUrl: `${url.origin}${url.pathname}`
	};
}
