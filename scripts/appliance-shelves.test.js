import test from 'node:test';
import assert from 'node:assert/strict';
import {
	APPLIANCE_SHELVES,
	BUILT_IN_SHELVES,
	shelfBySearch,
	shelfBySlug
} from '../src/lib/constants/shop.js';
import { buildProductQuery, parseProductFilters } from '../src/lib/server/productFilters.js';
import { inStoreNotice } from '../src/lib/constants/inStoreAppliances.js';

/** Records every call made on a Supabase query. */
function fakeClient() {
	/** @type {any[]} */
	const calls = [];
	/** @type {any} */
	const query = new Proxy(
		{},
		{
			get:
				(_, name) =>
				(/** @type {any[]} */ ...args) => {
					calls.push([name, ...args]);
					return query;
				}
		}
	);
	return { client: query, calls };
}

/** Postgres word edges as JavaScript ones. @param {string} pattern */
const toJs = (pattern) => new RegExp(pattern.replace(/\\[mM]/g, '\\b'), 'i');

test('each shelf lists its own kind and nothing else', () => {
	const [fridges, stoves] = ['refrigerators', 'stoves'].map((s) =>
		toJs(/** @type {any} */ (shelfBySlug(s)).pattern)
	);
	for (const name of ['Frigidaire 30 inch top freezer refrigerator', 'Mini fridge']) {
		assert.ok(fridges.test(name));
		assert.ok(!stoves.test(name));
	}
	for (const name of ['Frigidaire 30 inch electric stove', 'Kenmore gas range']) {
		assert.ok(stoves.test(name));
		assert.ok(!fridges.test(name));
	}
	assert.ok(!stoves.test('Orange chair'));
	assert.ok(!stoves.test('Whirlpool electric washer and dryer set'));
});

test('a shelf filters appliances by name; an unknown one is ignored', () => {
	const { client, calls } = fakeClient();
	buildProductQuery(client, parseProductFilters(new URLSearchParams('shelf=stoves')));
	assert.ok(calls.some((c) => c[0] === 'eq' && c[1] === 'category' && c[2] === 'APPLIANCES'));
	assert.ok(calls.some((c) => c[0] === 'filter' && c[1] === 'name' && c[2] === 'imatch'));
	assert.equal(parseProductFilters(new URLSearchParams('shelf=x')).shelf, '');
});

test('the ad landing searches carry the shelf heading, other searches do not', () => {
	assert.equal(shelfBySearch('refrigerator')?.slug, 'refrigerators');
	assert.equal(shelfBySearch(' Stove ')?.slug, 'stoves');
	assert.equal(shelfBySearch('gas stove'), null);
	assert.equal(shelfBySearch(''), null);
});

test('an empty shelf sends the shopper to the phone', () => {
	for (const { slug } of APPLIANCE_SHELVES) assert.ok(inStoreNotice(slug, []));
	assert.equal(new Set(BUILT_IN_SHELVES.map((s) => s.slug)).size, BUILT_IN_SHELVES.length);
});
