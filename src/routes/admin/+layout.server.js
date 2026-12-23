import { redirect } from '@sveltejs/kit';
import { STRIPE_SECRET_KEY } from '$env/static/private';
import { canTakeRealPayments } from '$lib/server/paymentMode.js';

/**
 * Admin layout server load — ensures user is authenticated.
 * The hooks.server.js already redirects unauthenticated users,
 * but this provides the user object to the admin layout/pages.
 *
 * @type {import('@sveltejs/kit').ServerLoad}
 */
export function load({ locals }) {
	if (!locals.user) {
		throw redirect(303, '/login');
	}

	return {
		onlinePayments: canTakeRealPayments(STRIPE_SECRET_KEY, process.env.VERCEL_ENV),
		user: {
			email: locals.user.email ?? ''
		}
	};
}
