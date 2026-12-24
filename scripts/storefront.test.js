import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice, priceParts } from '../src/lib/utils/price.js';
import { hasRoomPhoto, listingFacts } from '../src/lib/utils/listingFacts.js';
import { splitFeatures } from '../src/lib/utils/description.js';
import { setTitle, shortenPieces, tidyName, pieceKinds } from '../src/lib/utils/setTitle.js';
import { leadWithWholeSet } from '../src/lib/server/productImages.js';
import { WHOLE_SET_PHOTO } from '../src/lib/constants/setPhotos.js';
import { openStatus } from '../src/lib/constants/hours.js';

test('prices show thousands separators and two decimals', () => {
	assert.equal(formatPrice('2699.99'), '$2,699.99');
	assert.equal(formatPrice(1000), '$1,000.00');
	assert.deepEqual(priceParts('259.99'), { dollars: '$259', cents: '99' });
});

test('appliance facts come only from the listing text', () => {
	assert.deepEqual(
		listingFacts({
			category: 'APPLIANCES',
			name: 'Whirlpool electric dryer',
			description:
				'Whirlpool 7.0 cu. ft. 29-inch Electric Dryer in White. Used electric dryer, 30 days warranty.'
		}),
		['Electric', '7.0 cu. ft.', '30-day warranty']
	);
	assert.deepEqual(
		listingFacts({
			category: 'APPLIANCES',
			name: 'Amana washer and dryer set',
			description: 'Amana used electric set with 30 day’s warranty available'
		}),
		['Electric', '30-day warranty']
	);
	assert.deepEqual(
		listingFacts({
			category: 'APPLIANCES',
			name: 'Frigidaire refrigerator',
			description: 'An 18.6 cu. ft. fridge. 1 year warranty, delivery available.'
		}),
		['18.6 cu. ft.', '1-year warranty']
	);
	// A set's size could be either machine's.
	assert.deepEqual(
		listingFacts({
			category: 'APPLIANCES',
			name: 'Samsung washer and dryer set',
			description: 'Comes with a 4.4 cu. ft. washer.'
		}),
		[]
	);
	assert.deepEqual(
		listingFacts({ category: 'APPLIANCES', name: 'LG washer', description: '' }),
		[]
	);
	assert.deepEqual(
		listingFacts({
			category: 'APPLIANCES',
			name: 'Samsung washer and dryer combo',
			description: 'A 5.3 cu. ft. electric unit'
		}),
		['All-in-one', 'Electric', '5.3 cu. ft.']
	);
	assert.deepEqual(
		listingFacts({ category: 'LIVING_ROOMS', name: 'Sofa', description: '30 day warranty' }),
		[]
	);
});

test('catalog descriptions split into features and drop the repeated name', () => {
	assert.deepEqual(
		splitFeatures(
			'Gray Gel Leather, Power Motion Recliners, Cup Holder Console with Storage,\nGRAY 3 PC POWER RECLINING SECTIONAL (2 PWR)',
			'Gray 3 Pc Power Reclining Sectional (2 Pwr)'
		),
		['Gray Gel Leather', 'Power Motion Recliners', 'Cup Holder Console with Storage']
	);
	// Ordinary sentences stay as written.
	assert.equal(
		splitFeatures('Used electric dryer, tested, works fine, in white. Call us.', 'Dryer'),
		null
	);
	assert.equal(splitFeatures('', 'Dryer'), null);
});

test('open status follows store time and holiday entries', () => {
	// Wednesday Dec 23, 2026, 12:00 in Lafayette (UTC-5).
	assert.equal(openStatus(new Date('2026-12-23T17:00:00Z'))?.text, 'Open today until 7 PM');
	assert.equal(openStatus(new Date('2026-12-23T14:00:00Z'))?.text, 'Opens today at 10 AM');
	assert.deepEqual(openStatus(new Date('2026-12-24T01:00:00Z')), {
		open: false,
		text: 'Closed now, opens tomorrow at 10 AM',
		weekday: 'Wednesday'
	});
	const closed = [
		{ date: '2026-12-25', label: 'Christmas Day', closed: /** @type {const} */ (true) }
	];
	assert.equal(openStatus(new Date('2026-12-25T17:00:00Z'), closed)?.open, false);
	assert.equal(openStatus(new Date('2026-12-25T01:00:00Z'), closed)?.text, 'Closed now');
});

test('set names are short and say the color', () => {
	const name = 'Power Reclining Sofa, Power Reclining Loveseat, Power Relining Chair';
	assert.equal(shortenPieces(name), 'Power Reclining Sofa, Loveseat & Chair');
	assert.equal(shortenPieces('King Bed, Dresser, Mirror'), 'King Bed, Dresser, Mirror');
	const set = { setName: 'Living Room Set (U78)', name, colors: ['#964B00', '#C2B280'] };
	assert.equal(
		setTitle({ ...set, isBundle: true }),
		'Brown/Sand Power Reclining Sofa, Loveseat & Chair'
	);
	assert.equal(setTitle({ ...set, isBundle: false }), 'Brown/Sand Living Room Set');
	assert.equal(
		setTitle({ ...set, setName: 'Gray Bedroom Set', isBundle: true }),
		'Gray Bedroom Set'
	);
});

test('sets lead with the photo of the whole set, single pieces do not', () => {
	const image_url = ['https://x/a/B120-N.jpg', 'https://x/a/B120-C.jpg', 'https://x/a/B120.jpg'];
	const first = (/** @type {any} */ p, /** @type {any} */ o) =>
		leadWithWholeSet({ image_url, set_id: 's', ...p }, o).image_url[0];
	assert.match(first({ bundle_component_ids: ['1', '2'] }), /B120\.jpg$/);
	assert.match(first({}), /B120-N\.jpg$/);
	assert.match(first({}, { card: true }), /B120\.jpg$/);
	assert.match(first({ set_id: null }), /B120\.jpg$/);
	// A different first photo chosen in the admin wins.
	assert.match(first({ image_url: [...image_url].slice(1) }, { card: true }), /B120-C\.jpg$/);
	assert.equal(image_url[0], 'https://x/a/B120-N.jpg');
});

test('no photo swap leads to another swap, and supplier placeholders are dropped', () => {
	for (const wanted of Object.values(WHOLE_SET_PHOTO)) assert.ok(!(wanted in WHOLE_SET_PHOTO));
	const p = { image_url: ['https://x/U14.jpg', 'https://x/U14_Headrest.jpg'], set_id: null };
	assert.deepEqual(leadWithWholeSet(p).image_url, ['https://x/U14.jpg']);
	assert.deepEqual(leadWithWholeSet({ image_url: null }), { image_url: null });
});

test('only cards standing for a room get the wide photo', () => {
	assert.equal(hasRoomPhoto({ category: 'BEDROOMS', is_primary_listing: true }), true);
	assert.equal(hasRoomPhoto({ category: 'BEDROOMS', is_primary_listing: false }), false);
	assert.equal(hasRoomPhoto({ category: 'APPLIANCES', is_primary_listing: true }), false);
});

test('names cut short by the catalog lose the unfinished end', () => {
	assert.equal(
		tidyName('Black Sectional W/Bluetooth Speaker, And'),
		'Black Sectional W/Bluetooth Speaker'
	);
	assert.equal(
		tidyName('Black Sectional W/Bluetooth Speaker,'),
		'Black Sectional W/Bluetooth Speaker'
	);
	assert.equal(
		tidyName('Sofa W/Panel, Storage Arms/Usb And Wireles...'),
		'Sofa W/Panel, Storage Arms/Usb'
	);
	assert.equal(tidyName('Cool Gray Night Stand'), 'Cool Gray Night Stand');
});

test('pieces of a set are named by kind, worked out from the bundles if needed', () => {
	const kinds = pieceKinds([
		{ id: 'l', name: 'Sand Power Reclining Loveseat' },
		{ id: 's', name: 'Sand Power Reclining W/Reading Light, Usb And Wireles...' },
		{ id: 'c', name: 'Sand Power Recl...' },
		{ id: 'b1', name: 'Sofa & Loveseat', bundle_component_ids: ['s', 'l'] },
		{ id: 'b2', name: 'Sofa, Loveseat & Chair', bundle_component_ids: ['s', 'l', 'c'] }
	]);
	assert.deepEqual([...kinds].sort(), [
		['c', 'Chair'],
		['l', 'Loveseat'],
		['s', 'Sofa']
	]);

	// Two unknown pieces in one bundle: no guessing.
	const unsure = pieceKinds([
		{ id: 'a', name: 'Black Power Recl...' },
		{ id: 'b', name: 'Black Power Reclining W/...' },
		{ id: 'c', name: 'Sofa & Loveseat', bundle_component_ids: ['a', 'b'] }
	]);
	assert.equal(unsure.size, 0);
});

test('a photo listed twice is shown once', () => {
	const p = leadWithWholeSet({ image_url: ['x/a.jpg', 'x/b.jpg', 'x/a.jpg'], set_id: 1 });
	assert.deepEqual(p.image_url, ['x/a.jpg', 'x/b.jpg']);
});
