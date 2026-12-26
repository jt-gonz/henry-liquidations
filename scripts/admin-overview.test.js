// Run with: node --test scripts/admin-overview.test.js. Mocks only: no Supabase or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getAttentionCounts, NEEDS_ACTION } from '../src/lib/server/adminOverview.js';
import { setOrderDone } from '../src/lib/server/orderDone.js';
import { orderStatus } from '../src/lib/utils/orderStatus.js';

/**
 * Stand-in for the Supabase query builder that records each query and answers
 * it with `answer(query)`.
 * @param {(query: { table: string, calls: any[][] }) => any} answer
 */
function mockDb(answer) {
	/** @type {{ table: string, calls: any[][] }[]} */
	const queries = [];
	const db = {
		from(/** @type {string} */ table) {
			const query = { table, calls: /** @type {any[][]} */ ([]) };
			queries.push(query);
			/** @type {any} */
			const builder = {
				then: (/** @type {any} */ resolve, /** @type {any} */ reject) =>
					Promise.resolve()
						.then(() => answer(query))
						.then(resolve, reject)
			};
			for (const method of ['select', 'eq', 'gte', 'lte', 'is', 'or']) {
				builder[method] = (/** @type {any[]} */ ...args) => {
					query.calls.push([method, ...args]);
					return builder;
				};
			}
			return builder;
		}
	};
	return { db, queries };
}

/** @param {{ table: string, calls: any[][] }} q */
const kind = (q) =>
	q.table === 'orders'
		? 'orders'
		: q.table === 'chat_conversations'
			? 'chats'
			: q.calls.some(([m]) => m === 'lte')
				? 'low'
				: 'sold';

test('uses count-only queries, so the 1000 row limit does not apply', async () => {
	const counts = { orders: 1500, chats: 4, low: 3, sold: 0 };
	const { db, queries } = mockDb((q) => ({ count: counts[kind(q)], error: null }));
	assert.deepEqual(await getAttentionCounts(db), counts);
	for (const q of queries) {
		assert.deepEqual(q.calls[0], ['select', 'id', { count: 'exact', head: true }]);
	}
});

test('counts paid orders that still need work, the same as the orders page', async () => {
	const { db, queries } = mockDb(() => ({ count: 1, error: null }));
	await getAttentionCounts(db);
	const orders = queries.find((q) => q.table === 'orders');
	assert.deepEqual(orders?.calls.slice(1), [
		['eq', 'payment_status', 'paid'],
		['is', 'shipping_address->>completed_at', null],
		['or', NEEDS_ACTION]
	]);
});

test('marking an order done keeps what else is saved on it, and can be undone', async () => {
	const row = {
		payment_status: 'paid',
		shipping_address: /** @type {any} */ ({ phone: '555', pickup_ready_sent_at: 'x' })
	};
	const db = {
		from: () => ({
			select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }),
			update: (/** @type {any} */ values) => ({
				eq: async () => (Object.assign(row, values), { error: null })
			})
		})
	};
	const now = new Date('2026-12-23T12:00:00Z');
	assert.deepEqual(await setOrderDone(db, '1', true, now), { ok: true });
	assert.deepEqual(row.shipping_address, {
		phone: '555',
		pickup_ready_sent_at: 'x',
		completed_at: now.toISOString()
	});
	assert.equal(orderStatus(row).text, 'Done');
	await setOrderDone(db, '1', false);
	assert.deepEqual(row.shipping_address, { phone: '555', pickup_ready_sent_at: 'x' });

	row.payment_status = 'refunded';
	assert.equal((await setOrderDone(db, '1', true)).ok, false);
});

test('leaves bundles out of both stock counts', async () => {
	const { db, queries } = mockDb(() => ({ count: 1, error: null }));
	await getAttentionCounts(db);
	for (const q of queries.filter((q) => q.table === 'products')) {
		assert.ok(q.calls.some(([m, f]) => m === 'or' && f.includes('bundle_component_ids.is.null')));
	}
});

test('a failed count is null, not 0, and the others still load', async (t) => {
	t.mock.method(console, 'error', () => {});
	const { db } = mockDb((q) => {
		if (kind(q) === 'orders') return { count: null, error: { message: 'boom' } };
		if (kind(q) === 'low') throw new Error('network');
		return { count: 2, error: null };
	});
	assert.deepEqual(await getAttentionCounts(db), { orders: null, chats: 2, low: null, sold: 2 });
});
