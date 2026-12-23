/**
 * Google Ads conversion tracking: website purchases and taps on a phone link.
 *
 * Does nothing until PUBLIC_GOOGLE_ADS_ID ("AW-...") is set. The two labels
 * come from the conversion actions created in Google Ads; an event whose
 * label is missing is not sent.
 *
 * The settings and `window` are passed in and there are no SvelteKit imports,
 * so plain `node --test` can load this file.
 *
 * @typedef {{ id: string, purchaseLabel: string, callLabel: string }} GoogleAdsConfig
 * @typedef {{ value: number, currency: string, transactionId: string }} Purchase
 */

/**
 * @param {Record<string, string | undefined>} env public environment variables
 * @returns {GoogleAdsConfig | null} null when tracking is off
 */
export function googleAdsConfig(env) {
	const id = env.PUBLIC_GOOGLE_ADS_ID?.trim() ?? '';
	if (!/^AW-\d+$/.test(id)) return null;
	return {
		id,
		purchaseLabel: env.PUBLIC_GOOGLE_ADS_PURCHASE_LABEL?.trim() ?? '',
		callLabel: env.PUBLIC_GOOGLE_ADS_CALL_LABEL?.trim() ?? ''
	};
}

/**
 * Load the Google tag once. Safe to call repeatedly: a page's onMount runs
 * before the layout's, so whichever needs the tag first starts it.
 *
 * @param {GoogleAdsConfig | null} config
 * @param {any} win
 */
export function startGoogleAds(config, win) {
	if (!config || win.gtag) return;
	win.dataLayer = win.dataLayer || [];
	// Google's tag only reads `arguments` objects from the queue, not arrays.
	win.gtag = function () {
		win.dataLayer.push(arguments);
	};
	win.gtag('js', new Date());
	// Measure ads only: no remarketing audiences (see the privacy policy).
	win.gtag('set', 'allow_ad_personalization_signals', false);
	win.gtag('config', config.id);

	const script = win.document.createElement('script');
	script.async = true;
	script.src = `https://www.googletagmanager.com/gtag/js?id=${config.id}`;
	win.document.head.appendChild(script);
}

/**
 * @param {GoogleAdsConfig | null} config
 * @param {any} win
 * @param {Purchase | null | undefined} purchase
 */
export function sendPurchase(config, win, purchase) {
	if (!config?.purchaseLabel || !purchase) return;
	startGoogleAds(config, win);
	win.gtag('event', 'conversion', {
		send_to: `${config.id}/${config.purchaseLabel}`,
		value: purchase.value,
		currency: purchase.currency,
		// Google ignores repeats of the same id, e.g. when the page is reloaded.
		transaction_id: purchase.transactionId
	});
}

/**
 * Report a click if it landed on a phone link.
 *
 * @param {GoogleAdsConfig | null} config
 * @param {any} win
 * @param {{ target: any }} event
 */
export function sendCallClick(config, win, event) {
	if (!config?.callLabel || !event.target?.closest?.('a[href^="tel:"]')) return;
	startGoogleAds(config, win);
	win.gtag('event', 'conversion', { send_to: `${config.id}/${config.callLabel}` });
}
