import { error, fail } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { supabaseAdmin } from '$lib/server/supabase.js';
import { deliverEmail, emailSettings } from '$lib/server/mailer.js';
import { setOrderDone } from '$lib/server/orderDone.js';
import { sendPickupReady } from '$lib/server/pickupReady.js';
import { renderPickupReadyEmail } from '$lib/server/pickupReadyEmail.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ params }) {
	const { data: order, error: fetchError } = await supabaseAdmin
		.from('orders')
		.select('*')
		.eq('id', params.id)
		.single();

	if (fetchError || !order) {
		throw error(404, 'Order not found');
	}

	let pickupEmail = null;
	if (order.payment_status === 'paid' && order.fulfillment_method === 'pickup') {
		const { subject, text } = renderPickupReadyEmail({
			items: order.items ?? [],
			ownMailbox: true
		});
		pickupEmail = { subject, text };
	}

	return {
		order,
		pickupEmail,
		emailReady: Boolean(emailSettings(env))
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	setDone: async ({ params, request }) => {
		const form = await request.formData();
		const result = await setOrderDone(supabaseAdmin, params.id, form.get('done') === 'true');
		if (!result.ok) return fail(result.status, { doneError: result.error });
		return { doneSaved: true };
	},

	pickupReady: async ({ params, request, locals }) => {
		if (!locals.user) return fail(401, { pickupError: 'Please sign in again.' });

		const form = await request.formData();
		const settings = emailSettings(env);
		try {
			const result = await sendPickupReady({
				db: supabaseAdmin,
				orderId: params.id,
				send: async (email) => {
					if (!settings) throw new Error('Email is not configured.');
					await deliverEmail(settings, email);
				},
				from: settings?.from,
				// The Gmail account is a real inbox, so replies to it are read.
				ownMailbox: settings?.provider === 'gmail',
				resend: form.get('resend') === 'true'
			});
			if (!result.ok) return fail(result.status, { pickupError: result.error });
			return { pickupSent: true, pickupWarning: result.warning };
		} catch (e) {
			// Provider errors can quote the recipient, so strip addresses before logging.
			const message = e instanceof Error ? e.message : String(e);
			console.error('Pickup email failed:', message.replace(/[^\s"'<>]+@[^\s"'<>]+/g, '[email]'));
			return fail(502, {
				pickupError: "The email didn't send. Please call the customer instead."
			});
		}
	}
};
