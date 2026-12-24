import { json } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { removeDrop, saveDrop } from '$lib/server/photoDrop.js';

/**
 * POST saves a product whose photos are already uploaded; DELETE takes one off
 * the list. The key from the private link is checked in photoDrop.js.
 *
 * @param {typeof saveDrop} action
 * @returns {import('./$types').RequestHandler}
 */
const handler =
	(action) =>
	async ({ request }) => {
		const body = await request.json().catch(() => null);
		const key = request.headers.get('x-photo-key');
		const result = await action({ db: supabaseAdmin, key, body });
		return json(result.body, { status: result.status });
	};

export const POST = handler(saveDrop);
export const DELETE = handler(removeDrop);
