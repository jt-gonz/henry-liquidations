/**
 * Saved chats. The customer side is reached with the conversation's id from an
 * httpOnly cookie, which is the only thing that opens it; the staff side runs
 * behind /admin. The Supabase client is passed in for scripts/chat.test.js.
 */
import { STORE_PHONE_DISPLAY } from '../../constants/delivery.js';
import { openStatus } from '../../constants/hours.js';
import { answer } from './bot.js';

export const MAX_MESSAGE = 1000;
/** Customer messages in one chat per day, then the store takes it from there. */
export const MAX_CUSTOMER_MESSAGES = 40;
/** Assistant answers across all chats per day. Bounds the AI bill. */
export const MAX_DAILY_ANSWERS = 600;
/** A chat left alone this long starts over with the next message. */
const EXPIRES_HOURS = 24;
/** Staff who haven't had the chat on screen for this long have left it. */
const STAFF_AWAY_MINUTES = 10;
const KEEP_MONTHS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const CALL_US = `Please call us at ${STORE_PHONE_DISPLAY}.`;
const TROUBLE = `Sorry, I can't answer right now. ${CALL_US}`;
const LIMIT = `I can't answer more questions in chat today. ${CALL_US}`;

/** @typedef {'bot' | 'waiting' | 'human' | 'closed'} ChatStatus */
/** @typedef {{ id: number, role: 'customer' | 'bot' | 'staff' | 'notice', body: string, created_at: string }} ChatMessage */

/** @param {string} what @param {{ message: string } | null} error */
function check(what, error) {
	if (error) throw new Error(`Failed to ${what}: ${error.message}`);
}

/** Only our own page paths, without the query. @param {unknown} page */
const cleanPage = (page) =>
	typeof page === 'string' && /^\/(?!\/)/.test(page) ? page.split(/[?#]/)[0].slice(0, 200) : null;

/**
 * The customer's latest chat, ended or not, unless it was a while ago.
 * @param {any} db @param {string | undefined} id @param {Date} now
 */
async function recentChat(db, id, now) {
	if (!id || !UUID.test(id)) return null;
	const { data, error } = await db
		.from('chat_conversations')
		.select('id, status, last_message_at, staff_seen_at, contact_info, handoff_at')
		.eq('id', id)
		.maybeSingle();
	check('load a chat', error);
	const idle = data ? now.getTime() - Date.parse(data.last_message_at) : 0;
	return idle > EXPIRES_HOURS * 60 * 60 * 1000 ? null : data;
}

/**
 * The customer's current chat, or null if the next message starts a new one.
 * @param {any} db @param {string | undefined} id @param {Date} [now]
 */
export async function openChat(db, id, now = new Date()) {
	const chat = await recentChat(db, id, now);
	return chat?.status === 'closed' ? null : chat;
}

/** @param {any} db @param {unknown} page */
async function startChat(db, page) {
	const { data, error } = await db
		.from('chat_conversations')
		.insert({ last_page: cleanPage(page) })
		.select('id, status, last_message_at, staff_seen_at, contact_info, handoff_at')
		.single();
	check('start a chat', error);
	return data;
}

/** @param {any} db @param {string} id @param {Record<string, any>} patch */
async function updateChat(db, id, patch) {
	const { error } = await db.from('chat_conversations').update(patch).eq('id', id);
	check('update a chat', error);
}

/** @param {any} db @param {string} id @param {ChatMessage['role']} role @param {string} body */
async function addMessage(db, id, role, body) {
	const { error } = await db
		.from('chat_messages')
		.insert({ conversation_id: id, role, body: body.slice(0, 8000) });
	check('save a chat message', error);
}

/**
 * Messages after a given one, oldest first.
 * @param {any} db @param {string} id @param {number} [after]
 * @returns {Promise<ChatMessage[]>}
 */
export async function messagesAfter(db, id, after = 0) {
	const { data, error } = await db
		.from('chat_messages')
		.select('id, role, body, created_at')
		.eq('conversation_id', id)
		.gt('id', after)
		.order('id')
		.limit(500);
	check('load chat messages', error);
	return data;
}

/**
 * What the chat window shows.
 * @param {any} db @param {string | undefined} id @param {number} [after]
 */
export async function chatState(db, id, after = 0) {
	const chat = await recentChat(db, id, new Date());
	if (!chat) return { status: null, hasContact: false, messages: [] };
	return {
		status: /** @type {ChatStatus} */ (chat.status),
		hasContact: !!chat.contact_info,
		messages: await messagesAfter(db, chat.id, after)
	};
}

/**
 * Marks the chat as waiting for a person and alerts the store, once.
 * @param {any} db @param {any} chat
 * @param {(event: { chatId: string, kind: 'person' | 'contact' }) => void} alert
 * @param {Date} now
 */
async function handOff(db, chat, alert, now) {
	const { data, error } = await db
		.from('chat_conversations')
		.update({ status: 'waiting', handoff_at: chat.handoff_at ?? now.toISOString() })
		.eq('id', chat.id)
		.eq('status', 'bot')
		.select('id');
	check('ask for a person', error);
	if (data.length) alert({ chatId: chat.id, kind: 'person' });
	return openStatus(now);
}

/** @param {{ open: boolean, text: string } | null} status */
const handOffNotice = (status) =>
	status?.open
		? `We've told the store. Someone may join this chat, or leave a phone number or email below and we'll get back to you. You can also call ${STORE_PHONE_DISPLAY}.`
		: `The store is closed right now. Leave a phone number or email below and we'll get back to you when we open.`;

/**
 * A customer message: saved, then answered by the assistant unless staff has
 * taken over.
 *
 * @param {{
 *   db: any,
 *   client: import('@anthropic-ai/sdk').Anthropic,
 *   chatId: string | undefined,
 *   text: unknown,
 *   page: unknown,
 *   alert: Parameters<typeof handOff>[2],
 *   now?: Date
 * }} input
 * @returns {Promise<{ error: string } | { chatId: string }>}
 */
export async function customerMessage({ db, client, chatId, text, page, alert, now = new Date() }) {
	const body = typeof text === 'string' ? text.trim() : '';
	if (!body) return { error: 'Write a message first.' };
	if (body.length > MAX_MESSAGE) {
		return { error: `Please keep messages under ${MAX_MESSAGE} characters.` };
	}

	const chat = (await openChat(db, chatId, now)) ?? (await startChat(db, page));
	await addMessage(db, chat.id, 'customer', body);

	const staffAway =
		chat.status === 'human' &&
		now.getTime() - Date.parse(chat.staff_seen_at ?? chat.last_message_at) >
			STAFF_AWAY_MINUTES * 60_000;
	await updateChat(db, chat.id, {
		last_message_at: now.toISOString(),
		preview: body.slice(0, 200),
		last_page: cleanPage(page),
		// The chat isn't finished after all, so it gets sorted again later.
		labeled_at: null,
		...(staffAway ? { status: 'waiting' } : {})
	});
	if (staffAway) {
		await addMessage(
			db,
			chat.id,
			'notice',
			'The store stepped away from the chat. The assistant is back.'
		);
		alert({ chatId: chat.id, kind: 'person' });
	} else if (chat.status === 'human') {
		return { chatId: chat.id };
	}

	const reply = await botReply({ db, client, chat, alert, now });
	if (reply) await addMessage(db, chat.id, 'bot', reply);
	return { chatId: chat.id };
}

/**
 * The assistant's answer, or null if staff took over while it was writing.
 * @param {{ db: any, client: any, chat: any, alert: Parameters<typeof handOff>[2], now: Date }} input
 * @returns {Promise<string | null>}
 */
async function botReply({ db, client, chat, alert, now }) {
	const since = new Date(now.getTime() - DAY_MS).toISOString();
	const counting = () =>
		db.from('chat_messages').select('id', { count: 'exact', head: true }).gte('created_at', since);
	const [mine, all] = await Promise.all([
		counting().eq('conversation_id', chat.id).eq('role', 'customer'),
		counting().eq('role', 'bot')
	]);
	check('count chat messages', mine.error ?? all.error);
	if (mine.count > MAX_CUSTOMER_MESSAGES || all.count >= MAX_DAILY_ANSWERS) return LIMIT;

	let text;
	try {
		text = await answer({
			client,
			db,
			stored: await messagesAfter(db, chat.id),
			now,
			askForPerson: async () => {
				const status = await handOff(db, chat, alert, now);
				return {
					store_told: true,
					store_status: status?.text ?? 'Hours unknown',
					tell_customer: handOffNotice(status)
				};
			}
		});
	} catch (e) {
		console.error('Chat assistant failed:', e instanceof Error ? e.message : e);
		text = TROUBLE;
	}

	const { data, error } = await db
		.from('chat_conversations')
		.select('status')
		.eq('id', chat.id)
		.maybeSingle();
	check('check a chat', error);
	return data?.status === 'bot' || data?.status === 'waiting' ? text : null;
}

/**
 * The "Talk to a person" button. Works even when the assistant doesn't.
 * @param {{ db: any, chatId: string | undefined, page: unknown, alert: Parameters<typeof handOff>[2], now?: Date }} input
 */
export async function requestPerson({ db, chatId, page, alert, now = new Date() }) {
	const chat = (await openChat(db, chatId, now)) ?? (await startChat(db, page));
	if (chat.status === 'bot') {
		const status = await handOff(db, chat, alert, now);
		await addMessage(db, chat.id, 'notice', handOffNotice(status));
		await updateChat(db, chat.id, { last_message_at: now.toISOString() });
	}
	return { chatId: chat.id };
}

/**
 * @param {{ db: any, chatId: string | undefined, name: unknown, contact: unknown, alert: Parameters<typeof handOff>[2], now?: Date }} input
 * @returns {Promise<{ error: string } | { chatId: string }>}
 */
export async function leaveContact({ db, chatId, name, contact, alert, now = new Date() }) {
	const chat = await openChat(db, chatId, now);
	if (!chat) return { error: 'This chat has ended. Send a message to start a new one.' };
	const info = typeof contact === 'string' ? contact.trim().slice(0, 200) : '';
	const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info);
	const digits = info.replace(/\D/g, '').length;
	const isPhone = /^[\d\s()+.-]+$/.test(info) && digits >= 10 && digits <= 15;
	if (!isEmail && !isPhone) return { error: 'Enter a phone number with area code, or an email.' };

	await updateChat(db, chat.id, {
		contact_name: typeof name === 'string' ? name.trim().slice(0, 100) || null : null,
		contact_info: info,
		...(chat.status === 'bot'
			? { status: 'waiting', handoff_at: chat.handoff_at ?? now.toISOString() }
			: {})
	});
	await addMessage(db, chat.id, 'notice', "Thanks. We'll get back to you.");
	alert({ chatId: chat.id, kind: 'contact' });
	return { chatId: chat.id };
}

/**
 * The page a customer with a chat moved to.
 * @param {any} db @param {string | undefined} chatId @param {unknown} page
 */
export async function customerMoved(db, chatId, page) {
	const path = cleanPage(page);
	const chat = path && (await openChat(db, chatId));
	if (!chat) return;
	await updateChat(db, chat.id, { last_page: path });
	if (/^\/(cart|checkout)(\/|$)/.test(path)) {
		const { error } = await db
			.from('chat_conversations')
			.update({ reached_cart_at: new Date().toISOString() })
			.eq('id', chat.id)
			.is('reached_cart_at', null);
		check('update a chat', error);
	}
}

// ── Staff side ─────────────────────────────────────────────────

export const PAGE_SIZE = 30;

/**
 * Chats that need a person first, then the latest.
 * @param {any} db @param {{ view: string, page: number }} options
 */
export async function listChats(db, { view, page }) {
	let query = db
		.from('chat_conversations')
		.select(
			'id, status, preview, last_message_at, contact_name, contact_info, topic, solved, summary',
			{ count: 'exact' }
		);
	if (view === 'waiting') query = query.eq('needs_person', true);
	const from = (page - 1) * PAGE_SIZE;
	const { data, error, count } = await query
		.order('needs_person', { ascending: false })
		.order('last_message_at', { ascending: false })
		.range(from, from + PAGE_SIZE - 1);
	check('load chats', error);
	return { chats: data, total: count ?? 0 };
}

/**
 * One chat for staff. Also notes that staff has it on screen.
 * @param {any} db @param {string} id @param {Date} [now]
 */
export async function staffChat(db, id, now = new Date()) {
	if (!UUID.test(id)) return null;
	const { data: chat, error } = await db
		.from('chat_conversations')
		.select('*')
		.eq('id', id)
		.maybeSingle();
	check('load a chat', error);
	if (!chat) return null;
	if (chat.status === 'human') await updateChat(db, id, { staff_seen_at: now.toISOString() });
	return { chat, messages: await messagesAfter(db, id) };
}

/** @type {Record<string, { from: ChatStatus[], to: ChatStatus, notice: string }>} */
const MOVES = {
	takeOver: {
		from: ['bot', 'waiting'],
		to: 'human',
		notice: 'Someone from the store joined the chat.'
	},
	handBack: {
		from: ['human'],
		to: 'bot',
		notice: 'The store left the chat. The assistant is back.'
	},
	close: { from: ['bot', 'waiting', 'human'], to: 'closed', notice: 'The store ended this chat.' }
};

/**
 * @param {any} db @param {string} id @param {'takeOver' | 'handBack' | 'close'} move
 * @param {Date} [now]
 * @returns {Promise<boolean>} False if the chat was no longer in a state that allows it.
 */
export async function moveChat(db, id, move, now = new Date()) {
	const { from, to, notice } = MOVES[move];
	const { data, error } = await db
		.from('chat_conversations')
		.update({ status: to, ...(to === 'human' ? { staff_seen_at: now.toISOString() } : {}) })
		.eq('id', id)
		.in('status', from)
		.select('id');
	check('update a chat', error);
	if (!data.length) return false;
	if (to === 'human') {
		const { error: joinError } = await db
			.from('chat_conversations')
			.update({ human_joined_at: now.toISOString() })
			.eq('id', id)
			.is('human_joined_at', null);
		check('update a chat', joinError);
	}
	await addMessage(db, id, 'notice', notice);
	return true;
}

/**
 * @param {any} db @param {string} id @param {string} text @param {Date} [now]
 * @returns {Promise<string | null>} What went wrong, if anything.
 */
export async function staffReply(db, id, text, now = new Date()) {
	const body = text.trim();
	if (!body) return 'Write a reply first.';
	if (body.length > 4000) return 'That reply is too long.';
	const { data, error } = await db
		.from('chat_conversations')
		.update({
			last_message_at: now.toISOString(),
			staff_seen_at: now.toISOString(),
			labeled_at: null
		})
		.eq('id', id)
		.eq('status', 'human')
		.select('id');
	check('reply', error);
	if (!data.length) return 'Take over the chat before replying.';
	await addMessage(db, id, 'staff', body);
	return null;
}

/** @param {any} db @param {string} id */
export async function deleteChat(db, id) {
	const { error } = await db.from('chat_conversations').delete().eq('id', id);
	check('delete a chat', error);
}

/** @param {any} db @param {Date} [now] @returns {Promise<number>} */
export async function deleteOldChats(db, now = new Date()) {
	const cutoff = new Date(now);
	cutoff.setMonth(cutoff.getMonth() - KEEP_MONTHS);
	const { count, error } = await db
		.from('chat_conversations')
		.delete({ count: 'exact' })
		.lt('last_message_at', cutoff.toISOString());
	check('delete old chats', error);
	return count ?? 0;
}

/**
 * @param {any} db @param {Date | string} start @param {Date | string} end
 * @returns {Promise<import('./types.js').ChatStats>}
 */
export async function chatStats(db, start, end) {
	const { data, error } = await db.rpc('get_chat_stats', {
		period_start: new Date(start).toISOString(),
		period_end: new Date(end).toISOString()
	});
	check('load chat numbers', error);
	return data;
}
