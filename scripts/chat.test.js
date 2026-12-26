// Run with: node --test scripts/chat.test.js. Mocks only: no Supabase, Claude or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, cleanAnswer, toHistory } from '../src/lib/server/chat/bot.js';
import {
	MAX_DAILY_ANSWERS,
	MAX_MESSAGE,
	chatState,
	customerMessage,
	leaveContact,
	moveChat,
	requestPerson,
	staffReply
} from '../src/lib/server/chat/conversations.js';
import { labelQuietChats } from '../src/lib/server/chat/label.js';
import { STAFF_PREFIX, systemPrompt } from '../src/lib/server/chat/prompt.js';
import { DELIVERY_TIERS } from '../src/lib/constants/delivery.js';
import { chatParts } from '../src/lib/utils/chatText.js';

/** A small in-memory stand-in for the two chat tables. */
function memoryDb() {
	/** @type {Record<string, any[]>} */
	const tables = { chat_conversations: [], chat_messages: [] };
	const db = {
		tables,
		from(/** @type {string} */ table) {
			/** @type {((row: any) => boolean)[]} */
			const filters = [];
			let mode = 'select';
			/** @type {any} */
			let values;
			let limit = Infinity;
			let head = false;
			const run = () => {
				const rows = tables[table];
				if (mode === 'insert') {
					const row =
						table === 'chat_messages'
							? { id: rows.length + 1, created_at: new Date().toISOString(), ...values }
							: {
									id: crypto.randomUUID(),
									status: 'bot',
									last_message_at: new Date().toISOString(),
									staff_seen_at: null,
									contact_info: null,
									handoff_at: null,
									human_joined_at: null,
									labeled_at: null,
									...values
								};
					rows.push(row);
					return [row];
				}
				const found = rows.filter((row) => filters.every((f) => f(row)));
				if (mode === 'update') found.forEach((row) => Object.assign(row, values));
				return found.slice(0, limit).map((row) => ({ ...row }));
			};
			/** @type {any} */
			const q = {
				select: (/** @type {any} */ _, /** @type {any} */ options) => ((head = !!options?.head), q),
				insert: (/** @type {any} */ v) => ((mode = 'insert'), (values = v), q),
				update: (/** @type {any} */ v) => ((mode = 'update'), (values = v), q),
				eq: (/** @type {string} */ c, /** @type {any} */ v) => (filters.push((r) => r[c] === v), q),
				is: (/** @type {string} */ c, /** @type {any} */ v) => (filters.push((r) => r[c] === v), q),
				in: (/** @type {string} */ c, /** @type {any[]} */ v) => (
					filters.push((r) => v.includes(r[c])),
					q
				),
				gt: (/** @type {string} */ c, /** @type {any} */ v) => (filters.push((r) => r[c] > v), q),
				gte: (/** @type {string} */ c, /** @type {any} */ v) => (filters.push((r) => r[c] >= v), q),
				lt: (/** @type {string} */ c, /** @type {any} */ v) => (filters.push((r) => r[c] < v), q),
				order: () => q,
				limit: (/** @type {number} */ n) => ((limit = n), q),
				single: async () => ({ data: run()[0], error: null }),
				maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
				then: (/** @type {any} */ resolve, /** @type {any} */ reject) =>
					Promise.resolve()
						.then(run)
						.then((data) => ({ data: head ? null : data, count: data.length, error: null }))
						.then(resolve, reject)
			};
			return q;
		}
	};
	return db;
}

/**
 * Claude, answering from a script. Records each request.
 * @param {(any | ((request: any) => any))[]} script
 */
function mockClient(script) {
	/** @type {any[]} */
	const requests = [];
	const create = async (/** @type {any} */ request) => {
		requests.push(structuredClone(request));
		const next = script.shift();
		return typeof next === 'function' ? next(request) : next;
	};
	return { requests, client: /** @type {any} */ ({ messages: { create } }) };
}
const says = (/** @type {string} */ text) => ({
	stop_reason: 'end_turn',
	content: [{ type: 'text', text }]
});
const calls = (/** @type {string} */ name, /** @type {any} */ input) => ({
	stop_reason: 'tool_use',
	content: [{ type: 'tool_use', id: 't1', name, input }]
});

/** @returns {any} */
function setup(/** @type {any[]} */ script = []) {
	const db = memoryDb();
	/** @type {string[]} */
	const alerts = [];
	const { client, requests } = mockClient(script);
	const alert = (/** @type {any} */ e) => void alerts.push(e.kind);
	return { db, client, requests, alerts, alert, page: '/shop?x=1' };
}
const bodies = (/** @type {any} */ db, /** @type {string} */ role) =>
	db.tables.chat_messages.filter((/** @type {any} */ m) => m.role === role).map((m) => m.body);

test('the assistant is told the real prices, hours and exchange policy', () => {
	const prompt = systemPrompt(new Date('2026-12-28T17:00:00Z'));
	for (const tier of DELIVERY_TIERS) assert.ok(prompt.includes(`$${tier.price}`));
	assert.match(prompt, /Monday, December 28, 2026/);
	assert.match(prompt, /exchange/i);
});

test('history starts with the customer, skips notices and marks staff', () => {
	assert.deepEqual(
		toHistory([
			{ role: 'notice', body: 'x' },
			{ role: 'bot', body: 'early' },
			{ role: 'customer', body: 'hi' },
			{ role: 'staff', body: 'hello' }
		]),
		[
			{ role: 'user', content: 'hi' },
			{ role: 'assistant', content: `${STAFF_PREFIX} hello` }
		]
	);
});

test('only links to pages that exist survive', () => {
	const paths = new Set(['/product/bed']);
	assert.equal(
		cleanAnswer(
			'[Bed](/product/bed) [Fake](/product/fake) [Out](https://evil.test) [D](/delivery)',
			paths
		),
		'[Bed](/product/bed) Fake Out [D](/delivery)'
	);
});

test('chat text becomes parts, never HTML or outside links', () => {
	assert.deepEqual(chatParts('A **bold** [Bed](/product/b) <b>x</b> [E](//evil.test)'), [
		{ kind: 'text', text: 'A ' },
		{ kind: 'bold', text: 'bold' },
		{ kind: 'text', text: ' ' },
		{ kind: 'link', text: 'Bed', href: '/product/b' },
		{ kind: 'text', text: ' <b>x</b> [E](//evil.test)' }
	]);
	assert.deepEqual(chatParts('**[Bed](/product/b)**'), [
		{ kind: 'link', text: 'Bed', href: '/product/b' }
	]);
});

test('a lookup result goes back to the assistant before it answers', async () => {
	const { client, requests } = mockClient([
		calls('delivery_price', { zip: '47904' }),
		says('Delivery is cheap.')
	]);
	const text = await answer({
		client,
		db: null,
		stored: [{ role: 'customer', body: 'Delivery to 47904?' }],
		askForPerson: async () => ({})
	});
	assert.equal(text, 'Delivery is cheap.');
	const result = requests[1].messages.at(-1).content[0];
	assert.equal(result.tool_use_id, 't1');
	assert.match(JSON.parse(result.content).price, /^\$\d+$/);
});

test('a message is saved and answered, and the next one continues the chat', async () => {
	const s = setup([says('Hello!'), says('Still here.')]);
	const first = await customerMessage({ ...s, chatId: undefined, text: ' Hi ' });
	const again = await customerMessage({ ...s, chatId: first.chatId, text: 'More' });
	assert.equal(again.chatId, first.chatId);
	assert.deepEqual(bodies(s.db, 'customer'), ['Hi', 'More']);
	assert.deepEqual(bodies(s.db, 'bot'), ['Hello!', 'Still here.']);
	assert.equal(s.db.tables.chat_conversations[0].last_page, '/shop');
	assert.equal(s.requests[1].messages.length, 3);
});

test('empty and oversized messages are refused before anything is saved', async () => {
	const s = setup();
	for (const text of ['  ', 'x'.repeat(MAX_MESSAGE + 1), null]) {
		assert.ok('error' in (await customerMessage({ ...s, chatId: undefined, text })));
	}
	assert.equal(s.db.tables.chat_conversations.length, 0);
});

test('a made-up chat id opens nothing', async () => {
	const s = setup();
	for (const id of ['1', "' or 1=1", crypto.randomUUID()]) {
		assert.deepEqual(await chatState(s.db, id), { status: null, hasContact: false, messages: [] });
	}
});

test('if the assistant fails, the customer is told to call', async (t) => {
	t.mock.method(console, 'error', () => {});
	const s = setup([
		() => {
			throw new Error('down');
		}
	]);
	await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	assert.match(bodies(s.db, 'bot')[0], /call us at \(765\)/);
});

test('past the daily limit the assistant is not called', async () => {
	const s = setup();
	for (let i = 0; i < MAX_DAILY_ANSWERS; i++) {
		s.db.tables.chat_messages.push({
			id: i + 1,
			conversation_id: 'other',
			role: 'bot',
			body: 'x',
			created_at: new Date().toISOString()
		});
	}
	await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	assert.equal(s.requests.length, 0);
	assert.match(bodies(s.db, 'bot').at(-1), /call us/);
});

test('asking for a person alerts the store once, and the assistant keeps answering', async () => {
	const s = setup([
		calls('ask_for_person', { reason: 'x' }),
		says('I told the store.'),
		says('Yes.')
	]);
	const { chatId } = await customerMessage({ ...s, chatId: undefined, text: 'A person please' });
	await requestPerson({ ...s, chatId });
	await customerMessage({ ...s, chatId, text: 'Do you deliver?' });
	assert.deepEqual(s.alerts, ['person']);
	assert.equal(s.db.tables.chat_conversations[0].status, 'waiting');
	assert.deepEqual(bodies(s.db, 'bot'), ['I told the store.', 'Yes.']);
});

test('the assistant is silent while staff has the chat, and back afterward', async () => {
	const s = setup([says('One'), says('Two')]);
	const { chatId } = await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	assert.equal(await staffReply(s.db, chatId, 'Too early'), 'Take over the chat before replying.');
	assert.equal(await moveChat(s.db, chatId, 'takeOver'), true);
	assert.equal(await moveChat(s.db, chatId, 'takeOver'), false);
	assert.equal(await staffReply(s.db, chatId, 'Henry here'), null);
	await customerMessage({ ...s, chatId, text: 'Great' });
	assert.deepEqual(bodies(s.db, 'bot'), ['One']);

	await moveChat(s.db, chatId, 'handBack');
	await customerMessage({ ...s, chatId, text: 'Thanks' });
	assert.deepEqual(bodies(s.db, 'bot'), ['One', 'Two']);
});

test('an answer is dropped if staff joins while it is being written', async () => {
	const s = setup();
	s.client.messages.create = async () => {
		await moveChat(s.db, s.db.tables.chat_conversations[0].id, 'takeOver');
		return says('Too late');
	};
	const result = await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	assert.ok('chatId' in result);
	assert.deepEqual(bodies(s.db, 'bot'), []);
});

test('if staff leaves without handing back, the assistant answers and the store is alerted', async () => {
	const s = setup([says('One'), says('Back')]);
	const { chatId } = await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	await moveChat(s.db, chatId, 'takeOver');
	const later = new Date(Date.now() + 11 * 60_000);
	await customerMessage({ ...s, chatId, text: 'Hello?', now: later });
	assert.deepEqual(bodies(s.db, 'bot'), ['One', 'Back']);
	assert.deepEqual(s.alerts, ['person']);
	assert.equal(s.db.tables.chat_conversations[0].status, 'waiting');
});

test('an ended chat still shows its last words, and the next message starts a new one', async () => {
	const s = setup([says('One'), says('New')]);
	const { chatId } = await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	await moveChat(s.db, chatId, 'close');
	const state = await chatState(s.db, chatId);
	assert.equal(state.status, 'closed');
	assert.equal(state.messages.at(-1)?.body, 'The store ended this chat.');
	const next = await customerMessage({ ...s, chatId, text: 'Another thing' });
	assert.notEqual(next.chatId, chatId);
});

test('contact details need a real phone number or email', async () => {
	const s = setup();
	const { chatId } = await requestPerson({ ...s, chatId: undefined });
	const leave = (/** @type {string} */ contact) =>
		leaveContact({ ...s, chatId, name: 'A', contact });
	assert.ok('error' in (await leave('555-1234')));
	assert.ok('error' in (await leave('call me')));
	assert.ok('chatId' in (await leave('(765) 555-0100')));
	assert.ok('chatId' in (await leave('a@example.com')));
	assert.deepEqual(s.alerts, ['person', 'contact', 'contact']);
});

test('quiet chats are sorted once, and ones with no customer message cost nothing', async () => {
	const s = setup([
		says('Hello'),
		says(
			JSON.stringify({
				topic: 'Delivery',
				solved: true,
				unanswered_question: null,
				missing_product: 'chest freezer',
				summary: 'Asked about delivery.'
			})
		)
	]);
	await customerMessage({ ...s, chatId: undefined, text: 'Hi' });
	await requestPerson({ ...s, chatId: undefined });
	const now = new Date(Date.now() + 60 * 60_000);
	assert.deepEqual(await labelQuietChats({ ...s, now }), { labeled: 2, failed: 0 });
	assert.deepEqual(await labelQuietChats({ ...s, now }), { labeled: 0, failed: 0 });
	assert.equal(s.requests.length, 2);
	assert.equal(s.db.tables.chat_conversations[0].topic, 'Delivery');
	assert.equal(s.db.tables.chat_conversations[0].missing_product, 'chest freezer');
});
