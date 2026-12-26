import { json } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { runAfterResponse } from '$lib/server/background.js';
import { deliverEmail, emailSettings } from '$lib/server/mailer.js';
import { anthropic, chatEnabled } from '$lib/server/chat/client.js';
import { renderChatAlert } from '$lib/server/chat/alertEmail.js';
import {
	chatState,
	customerMessage,
	customerMoved,
	leaveContact,
	requestPerson
} from '$lib/server/chat/conversations.js';

/** Holds the chat's id, which is the only thing that opens it. */
const COOKIE = 'chat';
const cookieOpts = {
	path: '/api/chat',
	httpOnly: true,
	sameSite: /** @type {const} */ ('strict'),
	secure: !dev,
	maxAge: 60 * 60 * 24 * 2
};

/**
 * Slows down one address hammering the chat. Kept in memory, so each server
 * instance counts on its own; the daily answer limit is what bounds the bill.
 * @type {Map<string, number[]>}
 */
const recent = new Map();
const PER_MINUTE = 12;

/** @param {string} address */
function tooFast(address) {
	const now = Date.now();
	if (recent.size > 5000) recent.clear();
	const times = (recent.get(address) ?? []).filter((t) => now - t < 60_000);
	times.push(now);
	recent.set(address, times);
	return times.length > PER_MINUTE;
}

/** @param {URL} url */
const afterParam = (url) =>
	Math.max(0, Number.parseInt(url.searchParams.get('after') ?? '', 10) || 0);

/** @param {string} origin */
const alertFrom =
	(origin) =>
	/** @param {{ chatId: string, kind: 'person' | 'contact' }} event */
	({ chatId, kind }) =>
		runAfterResponse(sendAlert(origin, chatId, kind), 'send a chat alert');

/** @param {string} origin @param {string} chatId @param {'person' | 'contact'} kind */
async function sendAlert(origin, chatId, kind) {
	const settings = emailSettings(env);
	const to = env.CHAT_ALERT_EMAIL || env.GMAIL_USER || env.REPORT_TO_EMAIL;
	if (!settings || !to) {
		console.error('Chat alert not sent: email is not configured.');
		return;
	}
	const { data, error } = await /** @type {any} */ (supabaseAdmin)
		.from('chat_conversations')
		.select('preview, contact_name, contact_info')
		.eq('id', chatId)
		.single();
	if (error) throw new Error(error.message);
	const email = renderChatAlert({ kind, url: `${origin}/admin/chats/${chatId}`, chat: data });
	await deliverEmail(settings, { to, ...email });
}

/**
 * GET /api/chat?after=<message id>: the chat so far, for the chat window.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ cookies, url }) {
	try {
		const state = await chatState(supabaseAdmin, cookies.get(COOKIE), afterParam(url));
		return json(state, { headers: { 'cache-control': 'no-store' } });
	} catch (e) {
		console.error(e);
		return json({ error: 'The chat did not load.' }, { status: 500 });
	}
}

/**
 * POST /api/chat with { action, ... }: 'message' { text }, 'person',
 * 'contact' { name, contact } or 'moved'. All take { page }.
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request, cookies, url, getClientAddress }) {
	const origin = request.headers.get('origin');
	if (origin && origin !== url.origin) return json({ error: 'Forbidden.' }, { status: 403 });
	if (!chatEnabled()) return json({ error: 'Chat is off right now.' }, { status: 503 });

	/** @type {any} */
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const db = supabaseAdmin;
	const chatId = cookies.get(COOKIE);
	const page = body?.page;
	const alert = alertFrom(url.origin);

	try {
		if (body?.action === 'moved') {
			await customerMoved(db, chatId, page);
			return new Response(null, { status: 204 });
		}
		if (tooFast(getClientAddress())) {
			return json(
				{ error: 'That was a lot at once. Wait a minute and try again.' },
				{ status: 429 }
			);
		}

		let result;
		if (body?.action === 'message') {
			result = await customerMessage({
				db,
				client: anthropic(),
				chatId,
				text: body.text,
				page,
				alert
			});
		} else if (body?.action === 'person') {
			result = await requestPerson({ db, chatId, page, alert });
		} else if (body?.action === 'contact') {
			result = await leaveContact({ db, chatId, name: body.name, contact: body.contact, alert });
		} else {
			return json({ error: 'Invalid request body.' }, { status: 400 });
		}
		if ('error' in result) return json(result, { status: 400 });

		cookies.set(COOKIE, result.chatId, cookieOpts);
		// A new chat has none of the messages the window already shows.
		const after = result.chatId === chatId ? afterParam(url) : 0;
		return json({
			...(await chatState(db, result.chatId, after)),
			restarted: result.chatId !== chatId
		});
	} catch (e) {
		console.error('Chat request failed:', e);
		return json({ error: 'That did not send. Try again.' }, { status: 500 });
	}
}
