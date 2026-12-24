import { json } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { savePhoto } from '$lib/server/photoDrop.js';

/**
 * PUT /api/photo-drop/photo?item=<uuid> — one photo as the raw request body.
 * One per request keeps each under Vercel's size limit, and a dropped
 * connection only loses that photo.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function PUT({ request, url }) {
	const { status, body } = await savePhoto({
		db: supabaseAdmin,
		key: request.headers.get('x-photo-key'),
		itemId: url.searchParams.get('item'),
		type: request.headers.get('content-type') ?? '',
		bytes: await request.arrayBuffer()
	});
	return json(body, { status });
}
