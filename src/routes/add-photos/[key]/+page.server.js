import { error } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { isActiveKey, listDrops } from '$lib/server/photoDrop.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, setHeaders }) {
	// The address is the password: keep it out of search and other sites' logs.
	setHeaders({
		'referrer-policy': 'no-referrer',
		'x-robots-tag': 'noindex, nofollow',
		'cache-control': 'private, no-store'
	});
	if (!(await isActiveKey(supabaseAdmin, params.key))) {
		error(404, 'This link no longer works. Ask for a new one.');
	}
	return {
		key: params.key,
		drops: await listDrops(supabaseAdmin, 'new', { mainPhotoOnly: true })
	};
}
