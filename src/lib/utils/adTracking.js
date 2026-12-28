/**
 * Google Ads and Meta Pixel events. Framework-free so it can be tested with a
 * fake window; the storefront uses the wrapper in $lib/ads.js.
 */

/** Pages whose address or contents must never reach an ad network. */
const PRIVATE_PATHS = ['/admin', '/login', '/add-photos'];

/** @param {string} pathname */
export function isPrivatePath(pathname) {
	return PRIVATE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Whether a click landed on a link that calls a phone number.
 * @param {{ target: any }} event
 */
export function isPhoneLinkClick(event) {
	return !!event.target?.closest?.('a[href^="tel:"]');
}

/**
 * @typedef {{ id: string, name: string, price: number, quantity?: number }} AdItem
 * @typedef {{ googleId?: string, googlePurchaseLabel?: string, googleCallLabel?: string, metaPixelId?: string }} AdConfig
 */

/** @param {AdItem[]} items */
const total = (items) =>
	Math.round(items.reduce((sum, i) => sum + Number(i.price) * (i.quantity ?? 1), 0) * 100) / 100;

/** @param {AdItem[]} items */
const googleItems = (items) =>
	items.map((i) => ({
		item_id: i.id,
		item_name: i.name,
		price: Number(i.price),
		quantity: i.quantity ?? 1
	}));

/** @param {AdItem[]} items */
const metaItems = (items) => ({
	content_type: 'product',
	content_ids: items.map((i) => i.id),
	contents: items.map((i) => ({ id: i.id, quantity: i.quantity ?? 1 }))
});

/**
 * Tags load on the first event. A network with no id configured stays off, and
 * both stay off for browsers that send the Global Privacy Control signal.
 *
 * @param {AdConfig} config
 * @param {any} win the browser window
 */
export function createAdTracker(config, win) {
	const optedOut = win.navigator?.globalPrivacyControl === true;
	const googleId = optedOut ? '' : (config.googleId ?? '');
	const metaPixelId = optedOut ? '' : (config.metaPixelId ?? '');
	let loaded = false;

	/** @param {string} src */
	function addScript(src) {
		const el = win.document.createElement('script');
		el.async = true;
		el.src = src;
		win.document.head.appendChild(el);
	}

	function load() {
		if (loaded) return;
		loaded = true;
		if (googleId) {
			win.dataLayer = win.dataLayer || [];
			// gtag.js only understands the `arguments` object, not an array.
			win.gtag = function () {
				win.dataLayer.push(arguments);
			};
			win.gtag('js', new Date());
			win.gtag('config', googleId, { send_page_view: false });
			addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleId)}`);
		}
		if (metaPixelId) {
			/** @type {any} */
			const fbq = function () {
				if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
				else fbq.queue.push(arguments);
			};
			fbq.push = fbq;
			fbq.loaded = true;
			fbq.version = '2.0';
			fbq.queue = [];
			// Page views are sent by pageView(), so the pixel must not add its own
			// on in-app navigation (that would include the private pages).
			fbq.disablePushState = true;
			win.fbq = win._fbq = fbq;
			// No automatic button-click or page-content collection.
			fbq('set', 'autoConfig', false, metaPixelId);
			fbq('init', metaPixelId);
			addScript('https://connect.facebook.net/en_US/fbevents.js');
		}
	}

	/**
	 * @param {string} name
	 * @param {Record<string, unknown>} params
	 */
	function google(name, params) {
		if (googleId) win.gtag('event', name, { send_to: googleId, ...params });
	}

	/**
	 * @param {string} googleName
	 * @param {string} metaName
	 * @param {AdItem[]} items
	 */
	function itemEvent(googleName, metaName, items) {
		load();
		const value = total(items);
		google(googleName, { currency: 'USD', value, items: googleItems(items) });
		if (metaPixelId) {
			win.fbq('track', metaName, { ...metaItems(items), currency: 'USD', value });
		}
	}

	return {
		pageView() {
			load();
			google('page_view', {});
			if (metaPixelId) win.fbq('track', 'PageView');
		},
		/** @param {AdItem} item */
		viewItem: (item) => itemEvent('view_item', 'ViewContent', [item]),
		/** @param {AdItem} item */
		addToCart: (item) => itemEvent('add_to_cart', 'AddToCart', [item]),
		/** @param {AdItem[]} items */
		beginCheckout: (items) => itemEvent('begin_checkout', 'InitiateCheckout', items),
		/** A tap on the store's phone number. Google only. */
		phoneTap() {
			if (!googleId || !config.googleCallLabel) return;
			load();
			google('conversion', { send_to: `${googleId}/${config.googleCallLabel}` });
		},
		/**
		 * `id` lets both networks drop repeats when the page is reloaded.
		 * @param {{ id: string, value: number, currency: string }} order
		 */
		purchase({ id, value, currency }) {
			load();
			if (googleId && config.googlePurchaseLabel) {
				google('conversion', {
					send_to: `${googleId}/${config.googlePurchaseLabel}`,
					transaction_id: id,
					value,
					currency
				});
			}
			if (metaPixelId) {
				win.fbq('track', 'Purchase', { value, currency }, { eventID: id });
			}
		}
	};
}
