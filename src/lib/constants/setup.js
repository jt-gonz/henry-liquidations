/**
 * Setup (assembly/placement) prices from the in-store sign, and the explicit
 * rules that decide which products are eligible for online setup.
 *
 * Setup is an optional add-on for DELIVERY orders only; pickup never has
 * setup. All amounts are computed on the server from this table: the client
 * only says which cart lines opted in and the floor level.
 *
 * TODO(owner): confirm every figure against the sign before launch.
 * This file has no imports so plain `node --test` can load it.
 */

/**
 * Bed sets: bed frame + dresser and mirror ("dresser mirror" on the sign
 * means the dresser and the mirror, per the owner), with a with-storage price.
 * `letter` is the size letter used in the product's `piece_type`
 * (bundle code like "KDM"). K and Q appear in the repo
 * (src/routes/product/[slug]/+page.svelte PIECE_ORDER); T and F are an
 * ASSUMPTION for Twin/Full and are verified against the product NAME as well.
 */
export const BED_SETUP = [
	{
		size: 'Twin',
		letter: 'T',
		name: 'Twin bed frame + dresser and mirror',
		price: 90,
		withStorage: 130
	},
	{
		size: 'Full',
		letter: 'F',
		name: 'Full bed frame + dresser and mirror',
		price: 100,
		withStorage: 140
	},
	{
		size: 'Queen',
		letter: 'Q',
		name: 'Queen bed frame + dresser and mirror',
		price: 110,
		withStorage: 150
	},
	{
		size: 'King',
		letter: 'K',
		name: 'King bed frame + dresser and mirror',
		price: 120,
		withStorage: 160
	}
];

export const SEATING_SETUP = [
	{ key: 'sofa_loveseat', name: 'Sofa and loveseat', price: 80, pieces: 2 },
	{ key: 'sofa_loveseat_chair', name: 'Sofa, loveseat and chair', price: 100, pieces: 3 }
];

/**
 * TODO(owner): on the sign these appear under a heading written
 * "Selectional" (probably "Sectional"), but the items listed are dining
 * sets. They are shown as "Dining table sets". Confirm the heading and
 * whether sectionals have their own setup price.
 */
export const DINING_SETUP = [
	{ key: 'dining_5', name: '5 pc dining table set', price: 90, pieces: 5 },
	{ key: 'dining_6', name: '6 pc dining table set', price: 130, pieces: 6 },
	{ key: 'dining_8', name: '8 pc dining table set', price: 170, pieces: 8 }
];

/**
 * Upper-floor setup (owner decision): choosing a second-floor setup adds a
 * flat $190 to the order's setup (once per order); third floor or higher
 * adds $20 per piece INSTEAD of the $190. Worded on the sign as "$190 for
 * second floor / third floor or more it is $20 per piece".
 *
 * "Piece" = one unit of furniture that is set up, counted per unit of
 * quantity: a bed set is 3 pieces (bed frame, dresser, mirror), sofa and
 * loveseat 2, sofa/loveseat/chair 3, an N pc dining set N.
 * TODO(owner): confirm this definition of "piece" and that $190 is correct
 * (it is higher than every other setup price on the sign).
 */
export const UPPER_FLOOR_SETUP = {
	secondFloor: 190,
	thirdFloorOrMorePerPiece: 20
};

/** Floor levels a customer can choose. */
export const FLOORS = ['ground', 'second', 'third_plus'];

/** Pieces in a bed set: bed frame, dresser, mirror. */
export const BED_SET_PIECES = 3;

/**
 * Flat lookup of every setup type by key: { label, price, pieces }.
 * Built from the arrays above so the sign prices live in ONE place.
 * @type {Record<string, { label: string, price: number, pieces: number }>}
 */
export const SETUP_TYPES = {};
for (const b of BED_SETUP) {
	const k = b.size.toLowerCase();
	SETUP_TYPES[`bed_${k}`] = { label: b.name, price: b.price, pieces: BED_SET_PIECES };
	SETUP_TYPES[`bed_${k}_storage`] = {
		label: `${b.name} (with storage)`,
		price: b.withStorage,
		pieces: BED_SET_PIECES
	};
}
for (const r of [...SEATING_SETUP, ...DINING_SETUP]) {
	SETUP_TYPES[r.key] = { label: r.name, price: r.price, pieces: r.pieces };
}

/** @param {unknown} category */
function normCategory(category) {
	return typeof category === 'string'
		? category
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, ' ')
				.trim()
		: '';
}

/**
 * EXPLICIT, TESTED eligibility rule: which setup type (key into SETUP_TYPES)
 * does a product have? Returns null when it cannot be derived reliably; the
 * caller then shows "Call to add setup" and charges nothing. The customer
 * never picks the setup type, so they cannot choose a cheaper one.
 *
 * Product data available (see README): name, description, category,
 * piece_type (item-code suffix; one letter for a piece, several for a
 * bundle), bundle_component_ids. There is NO structured size, storage,
 * sofa/loveseat/chair or dining piece-count field, so these rules read
 * explicit patterns from the product name (and piece_type for beds) and
 * decline anything ambiguous.
 *
 * @param {{ name?: unknown, description?: unknown, category?: unknown,
 *   piece_type?: unknown, bundle_component_ids?: unknown }} product
 * @returns {string | null}
 */
export function setupKeyForProduct(product) {
	if (!product || typeof product !== 'object') return null;
	const name = typeof product.name === 'string' ? product.name.trim() : '';
	const description = typeof product.description === 'string' ? product.description : '';
	const category = normCategory(product.category);
	const lower = name.toLowerCase();
	if (!name) return null;

	// Never offer setup when the listing looks like a sectional or recliner
	// (the sign does not price them) or mentions storage (the storage
	// price cannot be told apart reliably, so staff confirm it).
	if (/\bsectional\b|\brecliner|\breclining\b/.test(lower)) return null;

	// --- Bed set: bundle of bed + dresser + mirror, in a bedroom category.
	if (category.includes('bedroom')) {
		const comps = product.bundle_component_ids;
		if (!Array.isArray(comps) || comps.length !== 3) return null;
		const m = name.match(
			/^(?:.*\s)?(twin|full|queen|king)\s+bed(?:\s+frame)?\s*[-,]\s*dresser\s*[-,]\s*mirror$/i
		);
		if (!m) return null;
		if (/storage/i.test(name) || /storage/i.test(description)) return null;
		const size = BED_SETUP.find((b) => b.size.toLowerCase() === m[1].toLowerCase());
		if (!size) return null;
		// Cross-check with the bundle code, e.g. "KDM" = King + Dresser + Mirror.
		const pt = typeof product.piece_type === 'string' ? product.piece_type.toUpperCase() : '';
		if (pt !== `${size.letter}DM`) return null;
		return `bed_${size.size.toLowerCase()}`;
	}

	// --- Living room: explicit "sofa ... loveseat" (+ "chair") in the name.
	if (category.includes('living room')) {
		if (/\bsofa\b.*\bloveseat\b.*\bchair\b/.test(lower)) return 'sofa_loveseat_chair';
		if (/\bsofa\b.*\bloveseat\b/.test(lower)) return 'sofa_loveseat';
		return null;
	}

	// --- Dining: explicit "5/6/8 pc" and "dining" or "table" in the name.
	if (category.includes('dining')) {
		if (!/\bdining\b|\btable\b/.test(lower)) return null;
		const counts = new Set(
			[...lower.matchAll(/\b(\d{1,2})\s*-?\s*(?:pc|pcs|piece|pieces)\b/g)].map((x) => x[1])
		);
		if (counts.size !== 1) return null;
		const only = [...counts][0];
		return ['5', '6', '8'].includes(only) ? `dining_${only}` : null;
	}

	return null;
}
