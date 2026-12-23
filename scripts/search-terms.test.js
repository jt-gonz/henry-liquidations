// Run with: node --test scripts/search-terms.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSearchTerms } from '../src/lib/server/searchTerms.js';

/** Mirrors the query builder, translating Postgres word bounds to JS. */
function matches(query, { name, description = '', category = '' }) {
	const test = (pattern, text) => new RegExp(pattern.replace(/\\[mM]/g, '\\b'), 'i').test(text);
	const groups = parseSearchTerms(query);
	return (
		groups.length > 0 &&
		groups.every(
			(g) =>
				test(g.pattern, name) ||
				(g.inDescription && test(g.pattern, description)) ||
				(g.category !== null && test(g.category, category))
		)
	);
}

const product = (name, category, description = '') => ({ name, category, description });
const sofa = product('Gray Corduroy Motion Sofa W/Dropdown', 'LIVING_ROOMS', 'Pillowtop arms');
const sectional = product('Black 3 Pc Power Led Sectional', 'LIVING_ROOMS');
const loveseat = product('Gray Corduroy Motion Loveseat', 'LIVING_ROOMS');
const chair = product('Gray Corduroy Motion Glider Chair', 'LIVING_ROOMS');
const bed = product('Charcoal Gloss Queen Bed W/Led Light', 'BEDROOMS');
const dresser = product('Charcoal Gloss Dresser', 'BEDROOMS', 'Matches the bed, embedded LED');
const pillow = product('King Memory Foam Pillow', 'OCCASIONAL', 'Great on any sofa or bed');
const washer = product('LG top load washer only', 'APPLIANCES', 'Used electric appliance');
const dryer = product('Whirlpool electric dryers', 'APPLIANCES', 'Used electric appliance');
const combo = product('Amana washer and dryer set', 'APPLIANCES', 'Used electric appliance');
const all = [sofa, sectional, loveseat, chair, bed, dresser, pillow, washer, dryer, combo];

const found = (query) => all.filter((p) => matches(query, p));
const finds = (query, expected) => assert.deepEqual(found(query), expected, query);

test('couch and sofa find the same seating, never pillows', () => {
	for (const q of ['couch', 'Couches', 'Sofas', 'sofa', 'the couches'])
		finds(q, [sofa, sectional, loveseat]);
	finds('love seat', [loveseat]);
	finds('sectionals', [sectional]);
	finds('chairs', [chair]);
});

test('laundry words', () => {
	for (const q of ['Washers', 'washing machine', 'Washing Machines']) finds(q, [washer, combo]);
	finds('dryer', [dryer, combo]);
	finds('laundry', [washer, dryer, combo]);
	finds('washer and dryer', [combo]);
	finds('washer dryer set', [combo]);
	finds('electric dryer', [dryer, combo]);
});

test('rooms match plural category values', () => {
	for (const q of ['Living room', 'livingroom', 'living rooms'])
		finds(q, [sofa, sectional, loveseat, chair]);
	for (const q of ['bedroom', 'Bedrooms', 'bed room', 'bedroom set', 'bedroom furniture'])
		finds(q, [bed, dresser]);
	assert.ok(matches('recliner', product('Manual Chair', 'RECLINER_COLLECTION')));
});

test('beds ignores descriptions and words that merely contain bed', () => {
	for (const q of ['bed', 'Beds']) finds(q, [bed]);
	finds('queen bed', [bed]);
	finds('bed queen', [bed]);
});

test('things the store does not list stay empty', () => {
	for (const q of [
		'Fridge',
		'Refrigerator',
		'Stove',
		'Gas range',
		'Freezer',
		'Oven',
		'Kitchen',
		'gas dryer',
		'dining table'
	])
		finds(q, []);
});

test('no substring false matches', () => {
	assert.ok(!matches('range', product('Orange chair', 'X', 'Easy to arrange')));
	assert.ok(matches('gas range', product('Whirlpool gas range', 'APPLIANCES')));
	assert.ok(!matches('washer', product('Bosch dishwasher', 'APPLIANCES')));
	assert.ok(!matches('gas dryer', product('Electric dryer', 'APPLIANCES', 'Not a gas unit')));
});

test('other words match name or description, by word start', () => {
	finds('corduroy sofa', [sofa, loveseat]);
	finds('dressers', [dresser]);
	finds('charc', [bed, dresser]);
	finds('whirlpool dryers', [dryer]);
	finds('pillows', [pillow]);
});

test('filler-only and punctuation-only queries match nothing', () => {
	for (const q of ['', '   ', 'the', 'and for with', '!!!', '%_', '(),."\\']) {
		assert.deepEqual(parseSearchTerms(q), [], q);
	}
	finds('set of', [combo]);
});

test('punctuation is dropped and long queries are capped', () => {
	assert.equal(parseSearchTerms('sofa),name.eq.(x').length, 4);
	assert.ok(parseSearchTerms("kid's (bed)").every((g) => /^[\\mM()|? a-z]+$/.test(g.pattern)));
	assert.equal(parseSearchTerms('a1 b2 c3 d4 e5 f6 g7 h8 i9 j10').length, 8);
});

test('misspelled fridges and cooktop words find real listings', () => {
	const fridge = product('Samsung refrigerator', 'APPLIANCES');
	for (const q of [
		'frige',
		'friges',
		'refridgerator',
		'refridgerators',
		'refrigirator',
		'refrigerater',
		'refridge',
		'refrig'
	])
		assert.ok(matches(q, fridge), q);
	const range = product('Whirlpool gas range', 'APPLIANCES');
	const cooktop = product('GE electric cooktop', 'APPLIANCES');
	for (const q of ['cooktop', 'cook top', 'cooktops', 'stovetop', 'stove-top', 'stove']) {
		assert.ok(matches(q, range), q);
		assert.ok(matches(q, cooktop), q);
	}
});
