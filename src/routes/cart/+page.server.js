import { STRIPE_SECRET_KEY } from '$env/static/private';
import { canTakeRealPayments } from '$lib/server/paymentMode.js';

/** @type {import('./$types').PageServerLoad} */
export function load() {
	return { onlinePayments: canTakeRealPayments(STRIPE_SECRET_KEY, process.env.VERCEL_ENV) };
}
