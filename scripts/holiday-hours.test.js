// Run with: node --test scripts/holiday-hours.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	HOLIDAY_HOURS,
	holidayHoursStatus,
	openStatus,
	specialHoursSpec
} from '../src/lib/constants/hours.js';
import { legacyShopPath } from '../src/lib/utils/legacyRedirect.js';

const at = (iso) => new Date(iso);
// Made-up entries for testing only, not real store hours.
const entries = [
	{ date: '2027-01-01', label: 'B', opens: '12:00', closes: '15:00' },
	{ date: '2026-12-25', label: 'A', closed: true },
	{ date: '2027-05-31', label: 'C', display: 'Call us' }
];

test('2026 holiday hours match what the owner confirmed', () => {
	assert.deepEqual(
		HOLIDAY_HOURS.map((e) => [e.date, e.closed ? 'closed' : `${e.opens}-${e.closes}`]),
		[
			['2026-12-24', '10:00-15:00'],
			['2026-12-25', 'closed'],
			['2026-12-31', '10:00-15:00'],
			['2027-01-01', 'closed']
		]
	);
});

test('open status follows the holiday hours', () => {
	const text = (iso) => openStatus(at(iso))?.text;
	assert.equal(text('2026-12-24T01:30:00Z'), 'Closed now, opens tomorrow at 10 AM'); // Dec 23, 8:30 PM
	assert.equal(text('2026-12-24T16:00:00Z'), 'Open today until 3 PM');
	assert.equal(text('2026-12-24T20:00:00Z'), 'Closed now'); // closed on Christmas
	assert.equal(text('2026-12-25T17:00:00Z'), 'Closed now, opens tomorrow at 10 AM');
	assert.equal(text('2027-01-01T17:00:00Z'), 'Closed now, opens tomorrow at 10 AM');
});

test('confirmed stays true after the last holiday, but not next year', () => {
	const jan2 = holidayHoursStatus(at('2027-01-02T17:00:00Z'));
	assert.deepEqual([jan2.inWindow, jan2.season.length, jan2.confirmed], [true, 0, true]);
	assert.equal(holidayHoursStatus(at('2027-12-24T17:00:00Z')).confirmed, false);
});

test('window is Dec 23 to Jan 2 in Indianapolis time', () => {
	const inWindow = (iso) => holidayHoursStatus(at(iso), []).inWindow;
	assert.equal(inWindow('2026-12-23T04:59:00Z'), false); // still Dec 22 locally
	assert.equal(inWindow('2026-12-23T05:00:00Z'), true);
	assert.equal(inWindow('2026-12-31T23:00:00Z'), true);
	assert.equal(inWindow('2027-01-01T12:00:00Z'), true);
	assert.equal(inWindow('2027-01-03T04:59:00Z'), true); // still Jan 2 locally
	assert.equal(inWindow('2027-01-03T05:00:00Z'), false);
	assert.equal(inWindow('2026-07-04T12:00:00Z'), false);
});

test('season lists entries from today on, across New Year', () => {
	const labels = (list) => list.map((e) => e.label);
	const dec = holidayHoursStatus(at('2026-12-23T12:00:00Z'), entries);
	assert.deepEqual(labels(dec.season), ['A', 'B']);
	assert.deepEqual(labels(dec.upcoming), ['A', 'B', 'C']);
	const jan = holidayHoursStatus(at('2027-01-01T12:00:00Z'), entries);
	assert.deepEqual(labels(jan.season), ['B']);
	// 11 PM on Dec 25 locally is already Dec 26 in UTC.
	const late = holidayHoursStatus(at('2026-12-26T04:00:00Z'), entries);
	assert.deepEqual(labels(late.season), ['A', 'B']);
	const june = holidayHoursStatus(at('2027-06-01T12:00:00Z'), entries);
	assert.deepEqual(june.upcoming, []);
});

test('special hours schema', () => {
	const spec = specialHoursSpec(entries);
	assert.equal(spec.length, 2); // display-only entry is skipped
	assert.deepEqual([spec[1].opens, spec[1].closes], ['00:00', '00:00']);
	assert.equal(spec[0].validFrom, '2027-01-01');
});

test('old URLs map by whole slug words', () => {
	const cases = {
		'whirlpool-electric-dryer': '/shop/washers-dryers',
		Washers: '/shop/washers-dryers',
		'laundry-pair': '/shop/washers-dryers',
		'queen-bed-frame': '/shop/bedrooms',
		'6-drawer-dresser': '/shop/bedrooms',
		'gray-sectional': '/shop/living-rooms',
		'gas-stove': '/shop/stoves',
		'samsung-refrigerator': '/shop/refrigerators',
		appliances: '/shop/appliances',
		'embedded-shelf': '/shop',
		'orange-chair': '/shop',
		dishwasher: '/shop'
	};
	for (const [slug, path] of Object.entries(cases)) assert.equal(legacyShopPath(slug), path, slug);
	assert.equal(legacyShopPath('sofa', ['bedrooms']), '/shop');
	assert.equal(legacyShopPath('dryer', []), '/shop/washers-dryers');
});
