// Run with: npm test (Node's built-in runner; no Stripe/Supabase/network)
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDeliveryAddress } from '../src/lib/server/deliveryAddressCheck.js';
import {
	cardCondition,
	conditionForCategory,
	conditionForProduct
} from '../src/lib/constants/condition.js';

// Store at (0,0); 1 degree of latitude is about 69.09 miles.
const fake = {
	47904: { latitude: 0, longitude: 0 },
	11111: { latitude: 0.05, longitude: 0 }, // ~3.5 mi, $80
	12222: { latitude: 0.06, longitude: 0 }, // ~4.1 mi, $80
	55555: { latitude: 1, longitude: 0 }, // ~69 mi, $199
	66666: { latitude: 10, longitude: 0 } // outside the area
};
const loader = async () => fake;
const details = (/** @type {string | null} */ zip) => ({
	name: 'A Customer',
	address: { line1: '1 Main St', postal_code: zip, country: 'US' }
});

test('matching ZIP (including ZIP+4) is not flagged', async () => {
	const r = await checkDeliveryAddress(
		{ quotedZip: '11111', quotedFee: '80', shippingDetails: details('11111-1234') },
		loader
	);
	assert.equal(r, null);
});

test('farther address is flagged with the fee it should have cost', async () => {
	const r = await checkDeliveryAddress(
		{ quotedZip: '11111', quotedFee: '80', shippingDetails: details('55555') },
		loader
	);
	assert.deepEqual(r, {
		quoted_zip: '11111',
		address_zip: '55555',
		quoted_fee: 80,
		address_fee: 199,
		address_problem: null
	});
});

test('different ZIP in the same tier is still flagged, at the same fee', async () => {
	const r = await checkDeliveryAddress(
		{ quotedZip: '11111', quotedFee: '80', shippingDetails: details('12222') },
		loader
	);
	assert.equal(r?.address_fee, 80);
});

test('address outside the delivery area is flagged with a reason', async () => {
	const r = await checkDeliveryAddress(
		{ quotedZip: '11111', quotedFee: '80', shippingDetails: details('66666') },
		loader
	);
	assert.equal(r?.address_fee, null);
	assert.match(r?.address_problem ?? '', /outside our delivery area/);
});

test('missing address ZIP is flagged', async () => {
	const r = await checkDeliveryAddress(
		{ quotedZip: '11111', quotedFee: '80', shippingDetails: null },
		loader
	);
	assert.equal(r?.address_zip, null);
	assert.ok(r?.address_problem);
});

test('catalog category codes map to the right condition', () => {
	const used = ['APPLIANCES'];
	const fresh = [
		'ACCENT_CHAIR',
		'ACCENTS_TV_STANDS',
		'BEDROOMS',
		'BUNK_BEDS',
		'DAY_BEDS',
		'DINING_ROOMS',
		'LIVING_ROOMS',
		'OCCASIONAL',
		'STOOLS'
	];
	for (const c of used) assert.equal(conditionForCategory(c)?.label, 'Used', c);
	for (const c of fresh) assert.equal(conditionForCategory(c)?.label, 'New', c);
	for (const c of ['SUPPLIES', 'ACCESSORIES', '', null])
		assert.equal(conditionForCategory(c), null);
});

test('an appliance is used unless its listing says scratch and dent', () => {
	const fridge = (description) => ({ category: 'APPLIANCES', name: 'Fridge', description });
	assert.equal(conditionForProduct(fridge('Tested, works fine.')).label, 'Used');
	assert.equal(conditionForProduct(fridge(null)).label, 'Used');
	assert.equal(conditionForProduct(fridge('New, scratch and dent.')).label, 'Scratch and dent');
	assert.equal(cardCondition(fridge('Scratch & dent')), 'Scratch and dent');
	const sofa = { category: 'LIVING_ROOMS', name: 'Sofa', description: 'No scratch and dent' };
	assert.equal(conditionForProduct(sofa).label, 'New');
	assert.equal(cardCondition(sofa), null);
	assert.equal(cardCondition({ category: 'SUPPLIES' }), null);
});
