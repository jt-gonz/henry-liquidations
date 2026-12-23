// Run with: npm test. Mocks only: no Supabase or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { needsAdmin } from '../src/lib/server/auth.js';
import { handleAdminProductRequest, adjustStock } from '../src/lib/server/adminProducts.js';

/**
 * Minimal in-memory stand-in for the parts of the Supabase query builder
 * that adminProducts.js uses.
 * @param {any[]} rows
 */
function mockDb(rows) {
	const state = { rows: rows.map((r) => ({ ...r })), removedFiles: /** @type {string[]} */ ([]) };
	const db = {
		state,
		storage: {
			from: () => ({
				remove: async (/** @type {string[]} */ files) => {
					state.removedFiles.push(...files);
					return { error: null };
				}
			})
		},
		from() {
			/** @type {Array<(r: any) => boolean>} */
			const filters = [];
			/** @type {'select' | 'update' | 'delete'} */
			let op = 'select';
			/** @type {any} */
			let patch = null;
			const run = () => {
				const matched = state.rows.filter((r) => filters.every((f) => f(r)));
				if (op === 'update') matched.forEach((r) => Object.assign(r, patch));
				if (op === 'delete') state.rows = state.rows.filter((r) => !matched.includes(r));
				return matched.map((r) => ({ ...r }));
			};
			const q = {
				select: () => q,
				update: (/** @type {any} */ p) => ((op = 'update'), (patch = p), q),
				delete: () => ((op = 'delete'), q),
				eq: (/** @type {string} */ k, /** @type {any} */ v) => (filters.push((r) => r[k] === v), q),
				is: (/** @type {string} */ k, /** @type {any} */ v) => (
					filters.push((r) => (r[k] ?? null) === v),
					q
				),
				overlaps: (/** @type {string} */ k, /** @type {any[] | string} */ v) => {
					// Postgres array literal: every element is quoted, like JSON.
					const list = typeof v === 'string' ? JSON.parse(`[${v.slice(1, -1)}]`) : v;
					filters.push((r) => (r[k] ?? []).some((/** @type {any} */ x) => list.includes(x)));
					return q;
				},
				in: (/** @type {string} */ k, /** @type {any[]} */ v) => (
					filters.push((r) => v.includes(r[k])),
					q
				),
				maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
				then: (/** @type {any} */ resolve) => resolve({ data: run(), error: null })
			};
			return q;
		}
	};
	return db;
}

const admin = { email: 'owner@example.com' };
const ADMINS = 'owner@example.com';

test('admin products: non-admins are refused before anything is touched', async () => {
	const db = mockDb([{ id: 'p1', stock_quantity: 2, in_stock: true }]);
	for (const user of [null, { email: 'stranger@example.com' }]) {
		const res = await handleAdminProductRequest({
			user,
			adminEmails: ADMINS,
			db,
			id: 'p1',
			body: { action: 'delete' }
		});
		assert.equal(res.status, 403);
	}
	assert.equal(db.state.rows.length, 1);
});

test('admin products: stock minus never goes below zero and marks sold out', async () => {
	const db = mockDb([{ id: 'p1', stock_quantity: 1, in_stock: true, bundle_component_ids: null }]);
	const call = () =>
		handleAdminProductRequest({
			user: admin,
			adminEmails: ADMINS,
			db,
			id: 'p1',
			body: { action: 'adjust_stock', delta: -1 }
		});
	let res = await call();
	assert.equal(res.status, 200);
	assert.deepEqual(res.body.product, {
		id: 'p1',
		stock_quantity: 0,
		in_stock: false,
		bundle_component_ids: null
	});
	res = await call();
	assert.equal(/** @type {any} */ (res.body.product).stock_quantity, 0);
});

test('admin products: stock change refreshes bundles that contain the piece', async () => {
	const db = mockDb([
		{ id: 'a', stock_quantity: 1, in_stock: true, bundle_component_ids: null },
		{ id: 'b', stock_quantity: 4, in_stock: true, bundle_component_ids: null },
		{ id: 'set', stock_quantity: null, in_stock: true, bundle_component_ids: ['a', 'b'] }
	]);
	const res = await adjustStock(db, 'a', -1);
	assert.equal(res.ok, true);
	assert.equal(db.state.rows.find((r) => r.id === 'set').in_stock, false);
});

test('admin products: bundles and invalid steps are rejected', async () => {
	const db = mockDb([
		{ id: 'set', stock_quantity: null, in_stock: true, bundle_component_ids: ['a'] }
	]);
	const base = { user: admin, adminEmails: ADMINS, db, id: 'set' };
	assert.equal(
		(await handleAdminProductRequest({ ...base, body: { action: 'adjust_stock', delta: 1 } }))
			.status,
		400
	);
	for (const delta of [0, 1.5, 'x', 1000]) {
		const res = await handleAdminProductRequest({
			...base,
			body: { action: 'adjust_stock', delta }
		});
		assert.equal(res.status, 400);
	}
	assert.equal(
		(await handleAdminProductRequest({ ...base, body: { action: 'nope' } })).status,
		400
	);
});

test('admin products: sold out toggle only for items without a count', async () => {
	const db = mockDb([
		{ id: 'legacy', stock_quantity: null, bundle_component_ids: null, in_stock: true },
		{ id: 'counted', stock_quantity: 3, bundle_component_ids: null, in_stock: true }
	]);
	const base = { user: admin, adminEmails: ADMINS, db };
	let res = await handleAdminProductRequest({
		...base,
		id: 'legacy',
		body: { action: 'set_in_stock', in_stock: false }
	});
	assert.equal(res.status, 200);
	assert.equal(db.state.rows[0].in_stock, false);
	res = await handleAdminProductRequest({
		...base,
		id: 'counted',
		body: { action: 'set_in_stock', in_stock: false }
	});
	assert.equal(res.status, 400);
	assert.equal(db.state.rows[1].in_stock, true);
});

test('admin products: delete removes the row and only its own images', async () => {
	const db = mockDb([
		{
			id: 'p1',
			image_url: [
				'https://x.supabase.co/storage/v1/object/public/product-images/p1/a.webp',
				'https://elsewhere.example.com/b.jpg'
			]
		},
		{ id: 'p2', image_url: [] }
	]);
	const res = await handleAdminProductRequest({
		user: admin,
		adminEmails: ADMINS,
		db,
		id: 'p1',
		body: { action: 'delete' }
	});
	assert.equal(res.status, 200);
	assert.deepEqual(
		db.state.rows.map((r) => r.id),
		['p2']
	);
	assert.deepEqual(db.state.removedFiles, ['p1/a.webp']);
});

test('admin pages: the sign-in check follows the matched route', () => {
	const at = (/** @type {string} */ path, /** @type {string | null} */ id) =>
		needsAdmin({ url: new URL(path, 'https://shop.example'), route: { id } });
	assert.equal(at('/admin/orders', '/admin/orders'), true);
	assert.equal(at('/%61dmin/orders', '/admin/orders'), true);
	assert.equal(at('/admin', '/admin'), true);
	assert.equal(at('/admin/no-such-page', null), true);
	assert.equal(at('/shop', '/shop/[[category]]'), false);
	assert.equal(at('/login', '/login'), false);
});

test('admin products: deleting one piece of a set keeps the photos the others use', async () => {
	const url = (/** @type {string} */ n) => `https://x/product-images/catalog-import/${n}`;
	const db = mockDb([
		{ id: 'nightstand', image_url: [url('B1-N.jpg'), url('B1, all.jpg')] },
		{ id: 'bed', image_url: [url('B1, all.jpg')] }
	]);
	const res = await handleAdminProductRequest({
		user: admin,
		adminEmails: ADMINS,
		db,
		id: 'nightstand',
		body: { action: 'delete' }
	});
	assert.equal(res.status, 200);
	assert.deepEqual(db.state.removedFiles, ['catalog-import/B1-N.jpg']);
});
