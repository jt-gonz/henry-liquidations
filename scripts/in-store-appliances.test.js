// Run with: node --test scripts/in-store-appliances.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { inStoreNotice } from '../src/lib/constants/inStoreAppliances.js';

const product = (name, category) => ({ name, category });
const loveseat = product('Power Loveseat W/Console Fridge', 'LIVING_ROOMS');
const fridge = product('Samsung French Door Refrigerator', 'APPLIANCES');
const range = product('Whirlpool Gas Range', 'APPLIANCES');

/** The kinds a "We sell ..." notice names, or null. */
const inStoreAppliance = (search, products) =>
	inStoreNotice(search, products)?.heading.match(/^We sell (.+) at the store\.$/)?.[1] ?? null;

const expect = (queries, expected, products = []) => {
	for (const q of queries) assert.equal(inStoreAppliance(q, products), expected, String(q));
};

test('a loveseat with a fridge does not count as a listed fridge', () => {
	expect(['fridge'], 'fridges', [loveseat]);
});

test('a listed appliance ends the notice for its kind only', () => {
	expect(['fridge', 'samsung fridge', 'freezer'], null, [loveseat, fridge]);
	expect(['stove', 'gas oven'], null, [range]);
	expect(['fridge and stove'], 'stoves', [fridge]);
	expect(['fridge and stove'], 'fridges', [range]);
	expect(['fridge and stove'], null, [fridge, range]);
	expect(['stove'], 'stoves', [fridge, product('Over the Range Microwave', 'APPLIANCES')]);
});

test('fridge words and misspellings', () => {
	expect(
		[
			'Fridges',
			'refrigerator',
			'frige',
			'friges',
			'refridgerator',
			'refrigirators',
			'refrigerater',
			'refridge',
			'refrig',
			'samsung FRIDGE'
		],
		'fridges'
	);
});

test('stove words', () => {
	expect(
		['stove', 'gas stoves', 'oven', 'ranges', 'cooktop', 'cook top', 'stovetop', 'stove-top'],
		'stoves'
	);
	expect(['stove and fridge'], 'fridges and stoves');
});

test('half-typed and misspelled searches from the search log', () => {
	expect(['refr', 'refri', 'refridgeraor', 'refriera', 'refrdg', 'frid'], 'fridges');
	expect(['stov', 'electricstove', 'gasstove', 'stoves ranges', 'double oven'], 'stoves');
	expect(['refresh', 'black friday', 'frigidaire washer', 'toaster oven'], null);
});

test('furniture, microwave and range hood searches get no notice', () => {
	expect(
		[
			'loveseat with fridge',
			'love seat fridge',
			'sofas with fridge',
			'couches fridge',
			'sectional with fridge',
			'recliner fridge',
			'reclining fridge',
			'chair fridge',
			'console fridge',
			'table oven',
			'microwave oven',
			'range hood'
		],
		null
	);
});

test('other words and empty input get no notice', () => {
	expect(['orange sofa', 'orange', 'arrange', 'dryer', '', null, undefined], null);
});

test('missing product fields are tolerated', () => {
	expect(['fridge'], 'fridges', [{}, null, { name: 'Fridge' }, { category: 'APPLIANCES' }]);
	assert.equal(inStoreAppliance('fridge', undefined), 'fridges');
});

test('freezer searches say they are not sold alone, and offer fridges', () => {
	for (const q of ['freezer', 'freezers', 'freez', 'chest freezr']) {
		const notice = inStoreNotice(q, []);
		assert.equal(notice?.heading, "We don't sell freezers on their own.", q);
		assert.match(notice?.body ?? '', /We do sell fridges/);
	}
	expect(['fridge freezer', 'refrigerator with freezer'], 'fridges');
	expect(['freezer and stove'], 'stoves');
	assert.equal(inStoreNotice('freezer', [product('Fridge Freezer', 'APPLIANCES')]), null);
	assert.equal(inStoreNotice('loveseat with freezer', []), null);
});
