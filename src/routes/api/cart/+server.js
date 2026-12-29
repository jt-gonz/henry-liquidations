import { json } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { runAfterResponse } from '$lib/server/background.js';
import { cartVisitor, recordCart } from '$lib/server/cartLog.js';
import { validateCartItems } from '$lib/server/cartValidation.js';

/**
 * POST /api/cart
 *
 * The browser reports the cart after each change, for the Carts page in the
 * admin. Expected body: { items: [{ id, quantity }] }, empty for an empty cart.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST(event) {
	let body;
	try {
		body = await event.request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	/** @type {{ id: string, quantity: number }[]} */
	let items = [];
	if (!Array.isArray(body?.items) || body.items.length > 0) {
		const checked = validateCartItems(body?.items);
		if (!checked.ok) return json({ error: checked.error }, { status: 400 });
		items = checked.items;
	}

	const visitorId = cartVisitor(event, process.env.VERCEL_ENV);
	if (visitorId) runAfterResponse(recordCart(supabaseAdmin, visitorId, items), 'record cart');
	return new Response(null, { status: 204 });
}
