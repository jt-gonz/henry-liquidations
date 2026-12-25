import { stripe } from '$lib/server/stripe.js';
import { getPurchaseSummary } from '$lib/server/purchaseSummary.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ url }) {
	return { purchase: await getPurchaseSummary(url.searchParams.get('session_id'), stripe) };
}
