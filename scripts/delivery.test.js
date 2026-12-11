// Run with: npm test   (uses Node's built-in test runner; no extra tooling)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
	deliveryTierForMiles,
	DELIVERY_TIERS,
	DELIVERY_LIMIT_MILES,
	STORE_ZIP
} from '../src/lib/constants/delivery.js';
import { haversineMiles } from '../src/lib/utils/distance.js';
import { parseZip } from '../src/lib/utils/zip.js';

const zips = createRequire(import.meta.url)('us-zips');
const price = (m) => deliveryTierForMiles(m)?.price;

test('tier prices and boundaries (inclusive upper bound, rounded to 0.1 mi)', () => {
	assert.equal(price(0), 80);
	assert.equal(price(0.4), 80);
	assert.equal(price(10), 80);
	assert.equal(price(10.04), 80); // rounds to 10.0
	assert.equal(price(10.05), 90); // rounds to 10.1
	assert.equal(price(20), 90);
	assert.equal(price(20.1), 100);
	assert.equal(price(40), 100);
	assert.equal(price(40.1), 140);
	assert.equal(price(50), 140);
	assert.equal(price(50.1), 199);
	assert.equal(price(100), 199);
	assert.equal(price(100.04), 199); // rounds to 100.0
	assert.equal(deliveryTierForMiles(100.05), null); // rounds to 100.1: outside the area
	assert.equal(deliveryTierForMiles(2000), null);
});

test('invalid distances throw', () => {
	assert.throws(() => deliveryTierForMiles(-1), RangeError);
	assert.throws(() => deliveryTierForMiles(NaN), RangeError);
	assert.equal(DELIVERY_TIERS.length, 5);
	assert.equal(DELIVERY_LIMIT_MILES, 100);
	assert.equal(DELIVERY_TIERS.at(-1).maxMiles, 100);
});

test('haversine against known distances', () => {
	// Chicago (Loop) to NYC (Midtown) is about 711 miles great-circle.
	const d = haversineMiles(
		{ latitude: 41.8781, longitude: -87.6298 },
		{ latitude: 40.7128, longitude: -74.006 }
	);
	assert.ok(d > 705 && d < 718, `got ${d}`);
	assert.equal(haversineMiles({ latitude: 1, longitude: 1 }, { latitude: 1, longitude: 1 }), 0);
});

test('store ZIP is in the dataset and nearby ZIPs map to the first tier', () => {
	assert.ok(zips[STORE_ZIP]);
	assert.equal(price(haversineMiles(zips[STORE_ZIP], zips['47901'])), 80);
});

test('parseZip accepts 5 digits and ZIP+4, uses the first 5 digits', () => {
	assert.equal(parseZip('47904'), '47904');
	assert.equal(parseZip(' 47904 '), '47904');
	assert.equal(parseZip('47904-1234'), '47904');
	assert.equal(parseZip('479041234'), '47904');
	assert.equal(parseZip('47904 1234'), '47904');
});

test('parseZip never throws on odd payloads', () => {
	const weird = [
		{},
		[],
		[47904],
		47904,
		true,
		Symbol('x'),
		{
			toString: () => {
				throw new Error('boom');
			}
		},
		Object.create(null)
	];
	for (const w of weird) assert.equal(parseZip(w), null);
});

test('parseZip rejects bad input', () => {
	for (const bad of [
		'4790',
		'4790a',
		'abcde',
		'',
		null,
		undefined,
		'47904-12',
		'479041',
		'47904-12345'
	]) {
		assert.equal(parseZip(bad), null, String(bad));
	}
});
