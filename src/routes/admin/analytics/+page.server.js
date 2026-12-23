import { getDashboardStats } from '$lib/server/analyticsStats.js';
import { getAttentionCounts } from '$lib/server/adminOverview.js';
import { supabaseAdmin } from '$lib/server/supabase.js';

/**
 * Load the admin Overview: what needs doing, then traffic and sales.
 * @type {import('@sveltejs/kit').ServerLoad}
 */
export async function load() {
	const [stats, attention] = await Promise.all([
		getDashboardStats(),
		getAttentionCounts(supabaseAdmin)
	]);
	return { stats, attention };
}
