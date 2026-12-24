import { json } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { changeDrop, saveDrop } from '$lib/server/photoDrop.js';

/**
 * POST saves a product whose photos are already uploaded; PATCH fixes or
 * removes one. The key from the private link is checked in photoDrop.js.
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
export const PATCH = handler(changeDrop);
