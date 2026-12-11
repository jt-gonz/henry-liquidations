import { json } from '@sveltejs/kit';
import { supabase } from '$lib/server/supabase.js';
import { handleSetupQuote } from '$lib/server/setupQuoteHandler.js';

/**
 * POST /api/setup-quote
 *
 * Cart preview of which lines can take setup and what it costs. Display
 * only: checkout (/api/checkout) recomputes all setup charges itself from
 * the product data and the code price table, and never trusts this
 * response. Not authenticated (same trust level as product prices).
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const { status, body: payload } = await handleSetupQuote(body, async (ids) => {
		const { data, error } = await supabase
			.from('products')
			.select('id, name, description, category, piece_type, bundle_component_ids')
			.in('id', ids);
		if (error || !data) {
			console.error('Setup quote DB error:', error?.message);
			return null;
		}
		return new Map(data.map((p) => [p.id, p]));
	});
	return json(payload, { status });
}
