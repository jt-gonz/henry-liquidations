import { untrack } from 'svelte';
import { browser } from '$app/environment';
import { page } from '$app/state';
import { env } from '$env/dynamic/public';
import { createAdTracker, isPrivatePath } from '$lib/utils/adTracking.js';

/** @type {ReturnType<typeof createAdTracker> | undefined} */
let tracker;

/**
 * Send an ad event, e.g. `trackAd((ads) => ads.pageView())`. Does nothing on
 * the server, on private pages, or for a signed-in admin. Never throws, so an
 * ad tag can't break the store.
 *
 * @param {(ads: ReturnType<typeof createAdTracker>) => void} send
 */
export function trackAd(send) {
	if (!browser) return;
	untrack(() => {
		if (page.data?.isAdmin || isPrivatePath(window.location.pathname)) return;
		try {
			tracker ??= createAdTracker(
				{
					googleId: env.PUBLIC_GOOGLE_ADS_ID,
					googlePurchaseLabel: env.PUBLIC_GOOGLE_ADS_PURCHASE_LABEL,
					googleCallLabel: env.PUBLIC_GOOGLE_ADS_CALL_LABEL,
					metaPixelId: env.PUBLIC_META_PIXEL_ID
				},
				window
			);
			send(tracker);
		} catch (err) {
			console.error('Ad tracking failed:', err);
		}
	});
}
