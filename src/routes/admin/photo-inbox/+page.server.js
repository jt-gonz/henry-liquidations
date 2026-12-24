import { fail } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { activeKey, listDrops, replaceKey } from '$lib/server/photoDrop.js';

const VIEWS = ['new', 'done', 'removed'];

/** @type {import('./$types').PageServerLoad} */
export async function load({ url }) {
	const asked = url.searchParams.get('view') ?? '';
	const view = VIEWS.includes(asked) ? asked : 'new';

	try {
		const [key, drops] = await Promise.all([
			activeKey(supabaseAdmin),
			listDrops(supabaseAdmin, view)
		]);

		// Items whose ID matches a store product, so it's clear which are new.
		/** @type {Record<string, { id: string, name: string, price: number }>} */
		const inStore = {};
		const codes = [...new Set(drops.flatMap((d) => [d.item_code, d.item_code.toUpperCase()]))];
		if (codes.length > 0) {
			const { data, error } = await supabaseAdmin
				.from('products')
				.select('id, name, price, item_code')
				.in('item_code', codes);
			if (error) console.error('Failed to match product IDs:', error.message);
			for (const p of /** @type {any[]} */ (data ?? [])) inStore[p.item_code.toUpperCase()] = p;
		}

		return {
			view,
			link: key ? `${url.origin}/add-photos/${key}` : null,
			drops: drops.map((d) => ({ ...d, match: inStore[d.item_code.toUpperCase()] ?? null })),
			loadError: false
		};
	} catch (e) {
		console.error('Failed to load the photo inbox:', e);
		return { view, link: null, drops: [], loadError: true };
	}
}

/** @type {import('./$types').Actions} */
export const actions = {
	newLink: async () => {
		try {
			await replaceKey(supabaseAdmin);
		} catch (e) {
			console.error(e);
			return fail(500, { error: 'Could not make a link. Try again.' });
		}
		return { linkMade: true };
	},

	setStatus: async ({ request }) => {
		const form = await request.formData();
		const id = form.get('id')?.toString() ?? '';
		const status = form.get('status')?.toString() ?? '';
		if (!id || !VIEWS.includes(status)) return fail(400, { error: 'Could not update that item.' });

		const { error } = await /** @type {any} */ (supabaseAdmin)
			.from('photo_drops')
			.update({ status })
			.eq('id', id);
		if (error) {
			console.error('Failed to update photo drop:', error.message);
			return fail(500, { error: 'Could not update that item. Try again.' });
		}
		return {};
	}
};
