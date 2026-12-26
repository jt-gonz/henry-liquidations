import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { anthropic, chatEnabled } from '$lib/server/chat/client.js';
import { deleteOldChats } from '$lib/server/chat/conversations.js';
import { labelQuietChats } from '$lib/server/chat/label.js';

/**
 * GET /api/cron/chats, once a day (vercel.json), before the weekly report:
 * sorts finished chats for the insights page and deletes chats over a year old.
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ request }) {
	if (!env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) {
		return new Response('Unauthorized', { status: 401 });
	}
	const deleted = await deleteOldChats(supabaseAdmin);
	const labels = chatEnabled()
		? await labelQuietChats({ client: anthropic(), db: supabaseAdmin, limit: 100 })
		: null;
	return json({ deleted, labels });
}
