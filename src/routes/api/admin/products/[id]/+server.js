import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { handleAdminProductRequest } from '$lib/server/adminProducts.js';
import { trackServerEvent } from '$lib/analytics.js';

/**
 * POST /api/admin/products/[id]
 *
 * Storefront admin controls: change stock or delete a product from the
 * shop and product pages. The admin check runs here on every request
 * (see handleAdminProductRequest), not just in the UI.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request, params, locals, url }) {
	// Same-origin only. A JSON body already needs a CORS preflight from
	// another site, but refuse outright rather than rely on that.
	const origin = request.headers.get('origin');
	if (origin && origin !== url.origin) {
		return json({ error: 'Forbidden.' }, { status: 403 });
	}

	/** @type {unknown} */
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid request body.' }, { status: 400 });
	}

	const result = await handleAdminProductRequest({
		user: locals.user,
		adminEmails: env.ADMIN_EMAILS,
		db: supabaseAdmin,
		id: params.id,
		body
	});

	if (result.status === 200) {
		const b = /** @type {any} */ (body);
		trackServerEvent(b.action === 'delete' ? 'product_deleted' : 'inventory_quantity_updated', {
			product_id: params.id,
			source: 'storefront'
		});
	}

	return json(result.body, { status: result.status });
}
