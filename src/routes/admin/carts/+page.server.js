import { supabaseAdmin } from '$lib/server/supabase.js';
import { getCartReport } from '$lib/server/cartLog.js';

const DAYS = 30;

/** @type {import('@sveltejs/kit').ServerLoad} */
export async function load() {
	return { days: DAYS, report: await getCartReport(supabaseAdmin, DAYS) };
}
