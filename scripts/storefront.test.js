import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice, priceParts } from '../src/lib/utils/price.js';
import { listingFacts } from '../src/lib/utils/listingFacts.js';
import { splitFeatures } from '../src/lib/utils/description.js';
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
