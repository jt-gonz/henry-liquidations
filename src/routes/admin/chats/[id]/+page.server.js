import { error, fail, redirect } from '@sveltejs/kit';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { deleteChat, moveChat, staffChat, staffReply } from '$lib/server/chat/conversations.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params, depends }) {
	depends('chat:thread');
	const found = await staffChat(supabaseAdmin, params.id);
	if (!found) error(404, 'That chat was not found.');
	return found;
}

/** @param {'takeOver' | 'handBack' | 'close'} move */
const moveAction =
	(move) =>
	/** @param {import('./$types').RequestEvent} event */
	async ({ params }) => {
		try {
			if (await moveChat(supabaseAdmin, params.id, move)) return {};
			return fail(409, { error: 'The chat changed in the meantime. Check it and try again.' });
		} catch (e) {
			console.error(e);
			return fail(500, { error: 'That did not work. Try again.' });
		}
	};

/** @type {import('./$types').Actions} */
export const actions = {
	takeOver: moveAction('takeOver'),
	handBack: moveAction('handBack'),
	close: moveAction('close'),

	reply: async ({ params, request }) => {
		const text = (await request.formData()).get('text')?.toString() ?? '';
		try {
			const problem = await staffReply(supabaseAdmin, params.id, text);
			return problem ? fail(400, { error: problem }) : {};
		} catch (e) {
			console.error(e);
			return fail(500, { error: 'Your reply did not send. Try again.' });
		}
	},

	delete: async ({ params }) => {
		try {
			await deleteChat(supabaseAdmin, params.id);
		} catch (e) {
			console.error(e);
			return fail(500, { error: 'The chat was not deleted. Try again.' });
		}
		redirect(303, '/admin/chats');
	}
};
