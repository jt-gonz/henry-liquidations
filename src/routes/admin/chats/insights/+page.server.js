import { supabaseAdmin } from '$lib/server/supabase.js';
import { chatStats } from '$lib/server/chat/conversations.js';

const PERIODS = [7, 30, 90];

/** @type {import('./$types').PageServerLoad} */
export async function load({ url }) {
	const asked = Number(url.searchParams.get('days'));
	const days = PERIODS.includes(asked) ? asked : 30;
	const now = Date.now();
	try {
		const stats = await chatStats(
			supabaseAdmin,
			new Date(now - days * 24 * 60 * 60 * 1000),
			new Date(now)
		);
		return { days, periods: PERIODS, stats };
	} catch (e) {
		console.error(e);
		return { days, periods: PERIODS, stats: null };
	}
}
