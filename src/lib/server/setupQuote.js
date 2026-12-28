/**
 * Server-side setup pricing. The client only says which cart lines opted
 * into setup and which floor; every price, piece count and eligibility
 * decision is made here from the code table in $lib/constants/setup.js.
 * Relative imports so this can be unit-tested with plain `node --test`.
 */
import { SETUP_TYPES, FLOORS, UPPER_FLOOR_SETUP, setupKeyForProduct } from '../constants/setup.js';
import { STORE_PHONE_DISPLAY } from '../constants/delivery.js';

const callUs = `Call ${STORE_PHONE_DISPLAY} to add setup.`;

/**
 * @typedef {{ id: string, quantity: number, setup?: boolean }} CartLine
 * @typedef {{ id: string, name: string, description?: unknown, category?: unknown,
 *   piece_type?: unknown, bundle_component_ids?: unknown }} SetupProduct
 */

/**
 * Per-line setup availability for the cart UI. `eligible: false` means the
 * line shows "Call to add setup" and is never charged.
 *
 * @param {CartLine[]} cartItems
 * @param {Map<string, SetupProduct>} productMap
 */
export function describeSetupOptions(cartItems, productMap) {
	return cartItems.map((item, index) => {
		const product = productMap.get(item.id);
		const key = product ? setupKeyForProduct(product) : null;
		const type = key ? SETUP_TYPES[key] : null;
		return {
			index,
			id: item.id,
			eligible: !!type,
			key: key ?? null,
			label: type?.label ?? null,
			unitPrice: type?.price ?? null,
			pieces: type?.pieces ?? null
		};
	});
}

/** @typedef {{ name: string, unitPrice: number, quantity: number }} FloorFee */

/**
 * Upper-floor charges, shared by checkout and the order record so both list
 * the same amounts.
 *
 * @param {string} floor
 * @param {number} pieces pieces of furniture being set up
 * @returns {FloorFee[]}
 */
function upperFloorFees(floor, pieces) {
	if (pieces === 0) return [];
	if (floor === 'second') {
		return [
			{
				name: 'Upper-floor setup (2nd floor)',
				unitPrice: UPPER_FLOOR_SETUP.upperFloor,
				quantity: 1
			}
		];
	}
	if (floor === 'third_plus') {
		return [
			{
				name: 'Upper-floor setup (3rd floor or higher)',
				unitPrice: UPPER_FLOOR_SETUP.upperFloor,
				quantity: 1
			},
			{
				name: `3rd floor or higher, per piece (${pieces} pieces)`,
				unitPrice: UPPER_FLOOR_SETUP.thirdFloorOrMorePerPiece,
				quantity: pieces
			}
		];
	}
	return [];
}

/**
 * Compute the setup charges for an order, validating every input and
 * failing closed.
 *
 * Rules:
 * - Pickup orders may not include setup or an upper floor (400).
 * - Each opted-in line must exist and be eligible by setupKeyForProduct.
 * - Setup is priced PER UNIT: line price x quantity.
 * - floor: 'ground' (default, $0), 'second' (flat $190 once per order, only
 *   when at least one setup is chosen), 'third_plus' (the $190 plus
 *   $20 x total pieces). A non-ground floor with no setup chosen is
 *   rejected.
 *
 * @param {{ fulfillmentMethod: 'ship' | 'pickup', cartItems: CartLine[],
 *   productMap: Map<string, SetupProduct>, floor?: unknown }} args
 * @returns {{ ok: true, setup: SetupCharges } | { ok: false, error: string }}
 */
export function computeSetup({ fulfillmentMethod, cartItems, productMap, floor }) {
	const floorValue = floor === undefined || floor === null ? 'ground' : floor;
	if (typeof floorValue !== 'string' || !FLOORS.includes(floorValue)) {
		return { ok: false, error: 'Invalid floor selection.' };
	}

	/** @type {SetupLine[]} */
	const lines = [];
	for (const item of cartItems) {
		if (item.setup === undefined || item.setup === false) continue;
		if (item.setup !== true) return { ok: false, error: 'Invalid setup selection.' };

		if (fulfillmentMethod !== 'ship') {
			return { ok: false, error: 'Setup is only available with delivery.' };
		}
		const product = productMap.get(item.id);
		if (!product) return { ok: false, error: `Product not found: ${item.id}` };
		const key = setupKeyForProduct(product);
		const type = key ? SETUP_TYPES[key] : null;
		if (!key || !type) {
			return {
				ok: false,
				error: `Setup isn't available online for "${product.name}". ${callUs}`
			};
		}
		lines.push({
			id: item.id,
			name: product.name,
			quantity: item.quantity,
			key,
			label: type.label,
			unitPrice: type.price,
			pieces: type.pieces * item.quantity
		});
	}

	if (floorValue !== 'ground' && fulfillmentMethod !== 'ship') {
		return { ok: false, error: 'Upper-floor setup is only available with delivery.' };
	}
	if (floorValue !== 'ground' && lines.length === 0) {
		return { ok: false, error: 'Choose at least one setup item before selecting an upper floor.' };
	}

	const pieces = lines.reduce((n, l) => n + l.pieces, 0);
	const setupSubtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);

	const floorFees = upperFloorFees(floorValue, pieces);
	const floorTotal = floorFees.reduce((sum, f) => sum + f.unitPrice * f.quantity, 0);
	return {
		ok: true,
		setup: {
			floor: floorValue,
			lines,
			floorFees,
			pieces,
			total: setupSubtotal + floorTotal
		}
	};
}

/**
 * @typedef {{ id: string, name: string, quantity: number, key: string, label: string,
 *   unitPrice: number, pieces: number }} SetupLine
 * @typedef {{ floor: string, lines: SetupLine[],
 *   floorFees: FloorFee[],
 *   pieces: number, total: number }} SetupCharges
 */

/** Stripe-ready line descriptions (amounts in cents). @param {SetupCharges} setup */
export function setupStripeLines(setup) {
	/** @type {{ name: string, unitCents: number, quantity: number }[]} */
	const out = setup.lines.map((l) => ({
		name: `Setup: ${l.name}`.slice(0, 200),
		unitCents: l.unitPrice * 100,
		quantity: l.quantity
	}));
	for (const f of setup.floorFees) {
		out.push({ name: f.name, unitCents: f.unitPrice * 100, quantity: f.quantity });
	}
	return out;
}

const META_CHUNK = 450; // Stripe caps each metadata value at 500 characters

/**
 * Metadata for staff and the webhook (no database migration needed):
 * setup_floor, setup_total, and setup_items (compact
 * [productId, quantity, setupKey, unitPrice] tuples, split over
 * setup_items, setup_items_2, ... to stay under Stripe's 500 character cap).
 *
 * @param {SetupCharges} setup
 * @returns {Record<string, string>}
 */
export function setupMetadata(setup) {
	if (setup.lines.length === 0) return {};
	/** @type {Record<string, string>} */
	const meta = { setup_floor: setup.floor, setup_total: String(setup.total) };
	const tuples = setup.lines.map((l) => JSON.stringify([l.id, l.quantity, l.key, l.unitPrice]));
	/** @type {string[]} */
	let chunk = [];
	let n = 1;
	const flush = () => {
		meta[n === 1 ? 'setup_items' : `setup_items_${n}`] = `[${chunk.join(',')}]`;
		n += 1;
		chunk = [];
	};
	for (const t of tuples) {
		if (chunk.length > 0 && chunk.join(',').length + t.length + 3 > META_CHUNK) flush();
		chunk.push(t);
	}
	if (chunk.length > 0) flush();
	return meta;
}

/**
 * Webhook helper: rebuild order-item rows for staff from Stripe metadata.
 * The webhook event is signed by Stripe and the metadata was written by our
 * own checkout, but values are still validated against the code table.
 *
 * @param {Record<string, string | undefined>} metadata
 * @param {Map<string, string>} productNames product id -> name
 * @returns {{ product_id: string, name: string, price: number, quantity: number }[]}
 */
export function setupOrderItemsFromMetadata(metadata, productNames) {
	/** @type {{ product_id: string, name: string, price: number, quantity: number }[]} */
	const items = [];
	const floor = metadata.setup_floor;
	if (!floor) return items;

	let pieces = 0;
	for (const key of Object.keys(metadata).filter((k) => /^setup_items(_\d+)?$/.test(k))) {
		let tuples;
		try {
			tuples = JSON.parse(metadata[key] ?? '[]');
		} catch {
			continue;
		}
		for (const t of Array.isArray(tuples) ? tuples : []) {
			const [id, quantity, typeKey, unitPrice] = t;
			const type = SETUP_TYPES[typeKey];
			if (!type || !Number.isInteger(quantity) || quantity < 1) continue;
			pieces += type.pieces * quantity;
			items.push({
				product_id: `setup:${id}`,
				name: `Setup (${type.label}): ${productNames.get(id) ?? 'Unknown product'}`,
				price: Number(unitPrice),
				quantity
			});
		}
	}

	for (const f of upperFloorFees(floor, pieces)) {
		items.push({
			product_id: 'setup:upper-floor',
			name: f.name,
			price: f.unitPrice,
			quantity: f.quantity
		});
	}
	return items;
}
