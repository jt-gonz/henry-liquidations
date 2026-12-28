// Run with: npm test. Mocks only: no Stripe, Supabase, email or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	SETUP_TYPES,
	setupKeyForProduct,
	UPPER_FLOOR_SETUP,
	BED_SETUP,
	SEATING_SETUP,
	DINING_SETUP
} from '../src/lib/constants/setup.js';
import {
	computeSetup,
	describeSetupOptions,
	setupStripeLines,
	setupMetadata,
	setupOrderItemsFromMetadata
} from '../src/lib/server/setupQuote.js';
import { validateCartItems } from '../src/lib/server/cartValidation.js';
import { handleSetupQuote } from '../src/lib/server/setupQuoteHandler.js';

const bed = (size, letter, extra = {}) => ({
	id: `bed-${size}`,
	name: `${size} Bed Frame - Dresser - Mirror`,
	category: 'BEDROOMS',
	piece_type: `${letter}DM`,
	bundle_component_ids: ['a', 'b', 'c'],
	description: 'A nice bed',
	...extra
});
const sofa2 = { id: 'sl', name: 'Sofa and Loveseat', category: 'LIVING_ROOMS' };
const sofa3 = { id: 'slc', name: 'Sofa, Loveseat and Chair', category: 'LIVING_ROOMS' };
const dining = (n) => ({ id: `d${n}`, name: `${n} Pc Dining Table Set`, category: 'DINING_ROOMS' });
const products = [
	bed('Twin', 'T'),
	bed('Full', 'F'),
	bed('Queen', 'Q'),
	bed('King', 'K'),
	sofa2,
	sofa3,
	dining(5),
	dining(6),
	dining(8),
	{ id: 'sect', name: 'Sectional Sofa and Loveseat', category: 'LIVING_ROOMS' },
	{ id: 'elle', name: 'Elle', category: 'LIVING_ROOMS' },
	{ id: 'wd', name: 'Whirlpool Dryer', category: 'APPLIANCES' },
	bed('Queen', 'Q', { id: 'qstore', name: 'Queen Storage Bed Frame - Dresser - Mirror' }),
	bed('King', 'K', { id: 'kdesc', description: 'Bed with storage drawers' }),
	bed('King', 'Q', { id: 'mismatch' }),
	bed('King', 'K', { id: 'twoc', bundle_component_ids: ['a', 'b'] }),
	dining(7),
	{ id: 'multi', name: '5 pc or 8 pc Dining Table Set', category: 'DINING_ROOMS' }
];
const productMap = new Map(products.map((p) => [p.id, p]));
const run = (items, floor, method = 'ship') =>
	computeSetup({ fulfillmentMethod: method, cartItems: items, productMap, floor });

test('every setup type and price matches the sign', () => {
	const expect = {
		bed_twin: 90,
		bed_twin_storage: 130,
		bed_full: 100,
		bed_full_storage: 140,
		bed_queen: 110,
		bed_queen_storage: 150,
		bed_king: 120,
		bed_king_storage: 160,
		sofa_loveseat: 80,
		sofa_loveseat_chair: 100,
		dining_5: 90,
		dining_6: 130,
		dining_8: 170
	};
	assert.deepEqual(
		Object.fromEntries(Object.entries(SETUP_TYPES).map(([k, v]) => [k, v.price])),
		expect
	);
	assert.equal(BED_SETUP.length + SEATING_SETUP.length + DINING_SETUP.length, 9);
});

test('eligibility rule derives the right type per product', () => {
	const key = (id) => setupKeyForProduct(productMap.get(id));
	assert.equal(key('bed-Twin'), 'bed_twin');
	assert.equal(key('bed-Full'), 'bed_full');
	assert.equal(key('bed-Queen'), 'bed_queen');
	assert.equal(key('bed-King'), 'bed_king');
	// Bed sets are titled with commas on the storefront ("King Bed, Dresser, Mirror").
	for (const name of ['King Bed, Dresser, Mirror', 'Queen Bed Frame, Dresser, Mirror']) {
		const size = name.split(' ')[0];
		assert.equal(setupKeyForProduct(bed(size, size[0], { name })), `bed_${size.toLowerCase()}`);
	}
	assert.equal(key('sl'), 'sofa_loveseat');
	assert.equal(key('slc'), 'sofa_loveseat_chair');
	assert.equal(key('d5'), 'dining_5');
	assert.equal(key('d6'), 'dining_6');
	assert.equal(key('d8'), 'dining_8');
});

test('anything not reliably derivable is ineligible ("Call to add setup")', () => {
	for (const id of ['sect', 'elle', 'wd', 'qstore', 'kdesc', 'mismatch', 'twoc', 'd7', 'multi']) {
		assert.equal(setupKeyForProduct(productMap.get(id)), null, id);
	}
	for (const bad of [null, undefined, {}, { name: 5 }, 'x']) {
		assert.equal(setupKeyForProduct(bad), null);
	}
});

test('describeSetupOptions marks eligible vs call-to-add', () => {
	const opts = describeSetupOptions(
		[
			{ id: 'bed-Queen', quantity: 1 },
			{ id: 'elle', quantity: 1 },
			{ id: 'nope', quantity: 1 }
		],
		productMap
	);
	assert.deepEqual(
		opts.map((o) => [o.eligible, o.unitPrice]),
		[
			[true, 110],
			[false, null],
			[false, null]
		]
	);
});

test('ground floor: setup only, priced per unit', () => {
	const r = run([{ id: 'bed-King', quantity: 2, setup: true }], 'ground');
	assert.equal(r.ok, true);
	assert.equal(r.setup.total, 240);
	assert.deepEqual(r.setup.floorFees, []);
	assert.equal(r.setup.pieces, 6);
	const none = run([{ id: 'bed-King', quantity: 1 }]);
	assert.equal(none.ok && none.setup.total, 0);
});

test('2nd floor adds a flat $190 once per order', () => {
	const r = run(
		[
			{ id: 'bed-Queen', quantity: 1, setup: true },
			{ id: 'sl', quantity: 2, setup: true }
		],
		'second'
	);
	assert.equal(r.ok, true);
	assert.equal(r.setup.total, 110 + 160 + UPPER_FLOOR_SETUP.upperFloor);
	assert.equal(r.setup.floorFees.length, 1);
	assert.equal(r.setup.floorFees[0].quantity, 1);
	assert.equal(r.setup.floorFees[0].unitPrice, 190);
});

test('3rd floor or higher: $190 once plus $20 per piece', () => {
	const r = run([{ id: 'd6', quantity: 1, setup: true }], 'third_plus');
	assert.equal(r.ok, true);
	assert.equal(r.setup.pieces, 6);
	assert.equal(r.setup.total, 130 + 190 + 6 * 20);
	const lines = setupStripeLines(r.setup);
	assert.deepEqual(lines, [
		{ name: 'Setup: 6 Pc Dining Table Set', unitCents: 13000, quantity: 1 },
		{ name: 'Upper-floor setup (3rd floor or higher)', unitCents: 19000, quantity: 1 },
		{ name: '3rd floor or higher, per piece (6 pieces)', unitCents: 2000, quantity: 6 }
	]);
	// quantity 2 of a bed set (3 pieces each) = 6 pieces
	const two = run([{ id: 'bed-Full', quantity: 2, setup: true }], 'third_plus');
	assert.equal(two.setup.pieces, 6);
	assert.equal(two.setup.total, 200 + 190 + 120);
});

test('pickup rejects setup and upper floors', () => {
	assert.equal(run([{ id: 'sl', quantity: 1, setup: true }], 'ground', 'pickup').ok, false);
	assert.equal(run([{ id: 'sl', quantity: 1 }], 'second', 'pickup').ok, false);
	const plain = run([{ id: 'sl', quantity: 1 }], 'ground', 'pickup');
	assert.equal(plain.ok && plain.setup.total, 0);
});

test('invalid inputs fail closed', () => {
	assert.equal(run([{ id: 'elle', quantity: 1, setup: true }]).ok, false); // ineligible
	assert.equal(run([{ id: 'wd', quantity: 1, setup: true }]).ok, false);
	assert.equal(run([{ id: 'missing', quantity: 1, setup: true }]).ok, false);
	assert.equal(run([{ id: 'sl', quantity: 1, setup: 'yes' }]).ok, false);
	assert.equal(run([{ id: 'sl', quantity: 1, setup: true }], 'fourth').ok, false);
	assert.equal(run([{ id: 'sl', quantity: 1, setup: true }], 5).ok, false);
	assert.equal(run([{ id: 'sl', quantity: 1 }], 'second').ok, false); // floor without setup
	const callUs = run([{ id: 'elle', quantity: 1, setup: true }]);
	assert.match(callUs.error, /\(765\) 977-2492/);
});

test('forged client prices are ignored', () => {
	const forged = [
		{
			id: 'bed-King',
			quantity: 1,
			setup: true,
			setupPrice: 1,
			price: 1,
			total: 0,
			fee: 0,
			unitPrice: 1
		}
	];
	const r = run(forged, 'ground');
	assert.equal(r.ok && r.setup.total, 120);
	const clean = validateCartItems(forged);
	assert.equal(clean.ok, true);
	assert.deepEqual(Object.keys(clean.items[0]).sort(), ['id', 'quantity', 'setup']);
});

test('cart validation: ids, quantities, flags', () => {
	const ok = (items) => validateCartItems(items).ok;
	assert.equal(ok([{ id: 'a', quantity: 1 }]), true);
	assert.equal(ok([{ id: 'a', quantity: 99 }]), true);
	for (const q of [0, -1, 1.5, 100, '2', null, NaN, Infinity, undefined]) {
		assert.equal(ok([{ id: 'a', quantity: q }]), false, String(q));
	}
	for (const id of [undefined, null, 5, '', {}, ['a'], 'x'.repeat(101)]) {
		assert.equal(ok([{ id, quantity: 1 }]), false, String(id));
	}
	assert.equal(ok([{ id: 'a', quantity: 1, setup: 'true' }]), false);
	assert.equal(ok([{ id: 'a', quantity: 1, color: 5 }]), false);
	assert.equal(ok([]), false);
	assert.equal(ok('x'), false);
	assert.equal(ok([null]), false);
	assert.equal(ok(new Array(101).fill({ id: 'a', quantity: 1 })), false);
});

test('metadata round trip gives staff the setup rows', () => {
	const r = run(
		[
			{ id: 'bed-Queen', quantity: 1, setup: true },
			{ id: 'd8', quantity: 1, setup: true }
		],
		'third_plus'
	);
	const meta = setupMetadata(r.setup);
	assert.equal(meta.setup_floor, 'third_plus');
	assert.equal(meta.setup_total, String(r.setup.total));
	for (const v of Object.values(meta)) assert.ok(v.length <= 500);
	const names = new Map(products.map((p) => [p.id, p.name]));
	const rows = setupOrderItemsFromMetadata(meta, names);
	const sum = rows.reduce((s, x) => s + x.price * x.quantity, 0);
	assert.equal(sum, r.setup.total);
	assert.match(rows[0].name, /^Setup \(Queen bed frame \+ dresser and mirror\): Queen Bed Frame/);
	assert.equal(rows.at(-1).quantity, 11); // 3 + 8 pieces
	assert.deepEqual(setupOrderItemsFromMetadata({}, names), []);
	assert.deepEqual(setupMetadata(run([{ id: 'sl', quantity: 1 }]).setup), {});
});

test('metadata is chunked under the 500 character cap for big orders', () => {
	const many = Array.from({ length: 40 }, (_, i) => ({
		id: `bed-${i}`.padEnd(36, 'x'),
		quantity: 1,
		setup: true
	}));
	const map = new Map(many.map((m) => [m.id, bed('King', 'K', { id: m.id })]));
	const r = computeSetup({
		fulfillmentMethod: 'ship',
		cartItems: many,
		productMap: map,
		floor: 'ground'
	});
	assert.equal(r.ok, true);
	const meta = setupMetadata(r.setup);
	assert.ok(Object.keys(meta).length > 3);
	for (const v of Object.values(meta)) assert.ok(v.length <= 500);
	const rows = setupOrderItemsFromMetadata(meta, new Map());
	assert.equal(rows.length, 40);
});

test('setup quote endpoint logic with a mocked product fetch', async () => {
	const fetchProducts = async (ids) =>
		new Map(ids.filter((i) => productMap.has(i)).map((i) => [i, productMap.get(i)]));
	const ok = await handleSetupQuote(
		{
			items: [
				{ id: 'bed-Queen', quantity: 1, setup: true },
				{ id: 'elle', quantity: 1 }
			],
			fulfillmentMethod: 'ship',
			floor: 'second',
			total: 0
		},
		fetchProducts
	);
	assert.equal(ok.status, 200);
	assert.equal(ok.body.setup.total, 110 + 190);
	assert.deepEqual(
		ok.body.options.map((o) => o.eligible),
		[true, false]
	);
	const bad = await handleSetupQuote(
		{ items: [{ id: 'elle', quantity: 1, setup: true }], fulfillmentMethod: 'ship' },
		fetchProducts
	);
	assert.equal(bad.status, 400);
	const pickup = await handleSetupQuote(
		{ items: [{ id: 'sl', quantity: 1, setup: true }], fulfillmentMethod: 'pickup' },
		fetchProducts
	);
	assert.equal(pickup.status, 400);
	assert.equal(
		(await handleSetupQuote({ items: [{ id: 'sl', quantity: 0 }] }, fetchProducts)).status,
		400
	);
	assert.equal((await handleSetupQuote(null, fetchProducts)).status, 400);
	assert.equal(
		(await handleSetupQuote({ items: [{ id: 'sl', quantity: 1 }] }, async () => null)).status,
		500
	);
});
