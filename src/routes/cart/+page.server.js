import { env } from '$env/dynamic/private';
import { canTakeRealPayments } from '$lib/server/paymentMode.js';

/** @type {import('./$types').PageServerLoad} */
export function load() {
	return { onlinePayments: canTakeRealPayments(env.STRIPE_SECRET_KEY, process.env.VERCEL_ENV) };
}
