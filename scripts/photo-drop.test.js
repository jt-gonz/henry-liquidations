// Run with: npm test. Mocks only: no Supabase or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	MAX_PHOTOS,
	MAX_PHOTO_BYTES,
	changeDrop,
	isActiveKey,
	newKey,
	parsePrice,
	replaceKey,
	saveDrop,
	savePhoto
} from '../src/lib/server/photoDrop.js';

const KEY = 'k'.repeat(32);
const ID = '11111111-2222-4333-8444-555555555555';

/** In-memory stand-in for the parts of the Supabase client photoDrop.js uses. */
function mockDb() {
	/** @type {Record<string, any[]>} */
	const tables = { photo_drop_links: [{ id: 1, key: KEY, revoked_at: null }], photo_drops: [] };
	/** @type {string[]} */
	const files = [];
	const db = {
		tables,
		files,
		storage: {
			from: () => ({
				list: async (/** @type {string} */ folder) => ({
					data: files
						.filter((f) => f.startsWith(`${folder}/`))
						.map((f) => ({ name: f.split('/')[1] })),
					error: null
				}),
				upload: async (/** @type {string} */ path) => (files.push(path), { error: null })
			})
		},
		from(/** @type {string} */ table) {
			/** @type {Array<(r: any) => boolean>} */
			const filters = [];
			/** @type {any} */
			let patch = null;
			const run = () => {
				const rows = tables[table].filter((r) => filters.every((f) => f(r)));
				if (patch) rows.forEach((r) => Object.assign(r, patch));
				return rows;
			};
			const match = (/** @type {string} */ c, /** @type {any} */ v) => (
				filters.push((r) => (r[c] ?? null) === v),
				q
			);
			const q = {
				select: () => q,
				eq: match,
				is: match,
				update: (/** @type {any} */ p) => ((patch = p), q),
				insert: async (/** @type {any} */ row) => {
					if (row.id && tables[table].some((r) => r.id === row.id)) {
						return { error: { code: '23505', message: 'duplicate' } };
					}
					tables[table].push(table === 'photo_drops' ? { status: 'new', ...row } : row);
					return { error: null };
				},
				maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
				then: (/** @type {any} */ ok) => ok({ data: run(), error: null })
			};
			return q;
		}
	};
	return db;
}

const photo = { itemId: ID, type: 'image/jpeg', bytes: new ArrayBuffer(10) };

/** @param {any} db @param {number} count */
async function upload(db, count) {
	const paths = [];
	for (let i = 0; i < count; i++) {
		paths.push((await savePhoto({ db, key: KEY, ...photo })).body.path);
	}
	return paths;
}

test('reads prices the way people type them', () => {
	assert.equal(parsePrice('$1,299.50'), 1299.5);
	assert.equal(parsePrice(' 450 '), 450);
	assert.equal(parsePrice('.99'), 0.99);
	for (const bad of ['', '0', '-5', '12,5', '1.299,00', '1e3', 'abc', '$', '9999999', null]) {
		assert.equal(parsePrice(bad), null, String(bad));
	}
});

test('several photos are saved with one product, in order', async () => {
	const db = mockDb();
	const photos = (await upload(db, 3)).reverse();
	const body = { id: ID, item_code: ' B071-D ', price: '450', photos };
	assert.equal((await saveDrop({ db, key: KEY, body })).status, 200);
	assert.deepEqual(db.tables.photo_drops, [
		{ id: ID, item_code: 'B071-D', price: 450, photos, status: 'new' }
	]);

	// A retry after a lost answer succeeds and doesn't make a second one.
	assert.equal((await saveDrop({ db, key: KEY, body })).status, 200);
	assert.equal(db.tables.photo_drops.length, 1);
});

test('a wrong or replaced link can do nothing', async () => {
	const db = mockDb();
	const photos = await upload(db, 1);
	const body = { id: ID, item_code: 'A', price: '1', photos };
	for (const key of [null, '', 'x'.repeat(32)]) {
		assert.equal((await savePhoto({ db, key, ...photo })).status, 404);
		assert.equal((await saveDrop({ db, key, body })).status, 404);
		assert.equal((await changeDrop({ db, key, body })).status, 404);
	}
	await replaceKey(db);
	assert.equal(await isActiveKey(db, KEY), false);
	assert.equal(await isActiveKey(db, db.tables.photo_drop_links[1].key), true);
	assert.equal(db.files.length, 1);
	assert.equal(db.tables.photo_drops.length, 0);
});

test('refuses photos that are the wrong type, too big or misplaced', async () => {
	const db = mockDb();
	const status = async (/** @type {any} */ change) =>
		(await savePhoto({ db, key: KEY, ...photo, ...change })).status;
	assert.equal(await status({ type: 'image/svg+xml' }), 415);
	assert.equal(await status({ type: 'text/html' }), 415);
	assert.equal(await status({ bytes: new ArrayBuffer(0) }), 400);
	assert.equal(await status({ bytes: new ArrayBuffer(MAX_PHOTO_BYTES + 1) }), 413);
	assert.equal(await status({ itemId: '../other' }), 400);
	assert.equal(db.files.length, 0);
});

test('refuses a product without its details or with photos it does not own', async () => {
	const db = mockDb();
	const photos = await upload(db, 1);
	const good = { id: ID, item_code: 'A', price: '1', photos };
	const status = async (/** @type {any} */ change) =>
		(await saveDrop({ db, key: KEY, body: { ...good, ...change } })).status;
	assert.equal(await status({ item_code: ' ' }), 400);
	assert.equal(await status({ price: 'free' }), 400);
	assert.equal(await status({ photos: [] }), 400);
	assert.equal(await status({ photos: ['someone-else/1.jpg'] }), 400);
	assert.equal(await status({ photos: [photos[0], photos[0]] }), 400);
	assert.equal(await status({ photos: Array(MAX_PHOTOS + 1).fill(photos[0]) }), 400);
	assert.equal((await saveDrop({ db, key: KEY, body: null })).status, 400);
	assert.equal(db.tables.photo_drops.length, 0);
});

test('an item can be fixed or removed until it is processed', async () => {
	const db = mockDb();
	const photos = await upload(db, 1);
	await saveDrop({ db, key: KEY, body: { id: ID, item_code: 'A', price: '1', photos } });
	const change = (/** @type {any} */ body) =>
		changeDrop({ db, key: KEY, body: { id: ID, ...body } });

	assert.equal((await change({ item_code: 'B', price: '$2' })).status, 200);
	assert.deepEqual([db.tables.photo_drops[0].item_code, db.tables.photo_drops[0].price], ['B', 2]);
	assert.equal((await change({ remove: true })).status, 200);
	assert.equal(db.tables.photo_drops[0].status, 'removed');
	assert.equal(db.files.length, 1);
	assert.equal((await change({ item_code: 'C', price: '3' })).status, 409);
});

test('link keys are long and safe in an address', () => {
	const key = newKey();
	assert.match(key, /^[\w-]{32}$/);
	assert.notEqual(key, newKey());
});
