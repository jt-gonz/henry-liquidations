import { env } from '$env/dynamic/public';
import { stripe } from '$lib/server/stripe.js';
import { getPurchaseSummary } from '$lib/server/purchaseSummary.js';
import { googleAdsConfig } from '$lib/utils/googleAds.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ url }) {
	// Only ad tracking needs the order, so skip the Stripe call when it is off.
	if (!googleAdsConfig(env)) return { purchase: null };
	return { purchase: await getPurchaseSummary(stripe, url.searchParams.get('session_id')) };
}
