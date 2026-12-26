import { supabaseAdmin } from '$lib/server/supabase.js';
import { runAfterResponse } from '$lib/server/background.js';
import { anthropic, chatEnabled } from '$lib/server/chat/client.js';
import { PAGE_SIZE, listChats } from '$lib/server/chat/conversations.js';
import { labelQuietChats } from '$lib/server/chat/label.js';

const SORT_EVERY_MS = 5 * 60 * 1000;
let lastSort = 0;

/** @type {import('./$types').PageServerLoad} */
export async function load({ url, depends }) {
	depends('chat:list');
	const view = url.searchParams.get('view') === 'waiting' ? 'waiting' : 'all';
	const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '', 10) || 1);

	// Sorts today's finished chats without waiting for the nightly run. The page
	// refreshes itself, so not on every load.
	if (chatEnabled() && Date.now() - lastSort > SORT_EVERY_MS) {
		lastSort = Date.now();
		runAfterResponse(
			labelQuietChats({ client: anthropic(), db: supabaseAdmin, limit: 5 }),
			'sort finished chats'
		);
	}

	try {
		const { chats, total } = await listChats(supabaseAdmin, { view, page });
		return {
			view,
			page,
			chats,
			total,
			totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
			enabled: chatEnabled(),
			loadFailed: false
		};
	} catch (e) {
		console.error(e);
		return {
			view,
			page,
			chats: [],
			total: 0,
			totalPages: 1,
			enabled: chatEnabled(),
			loadFailed: true
		};
	}
}
