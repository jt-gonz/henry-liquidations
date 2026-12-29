/**
 * Reports the cart to the store after it changes, so staff can see which
 * products are left in carts (see $lib/server/cartLog.js). Browser only.
 */

const SENT_KEY = 'cart-reported';
const EMPTY = JSON.stringify({ items: [] });

/** @type {ReturnType<typeof setTimeout> | undefined} */
let timer;

/** @param {{ id: string, quantity: number }[]} items */
export function reportCart(items) {
	// Several quick changes (e.g. tapping + twice) go out as one report.
	clearTimeout(timer);
	timer = setTimeout(() => send(items), 800);
}

/** @param {{ id: string, quantity: number }[]} items */
async function send(items) {
	const body = JSON.stringify({
		items: items.map(({ id, quantity }) => ({ id: String(id), quantity }))
	});
	try {
		// This also runs on every page load, when usually nothing has changed.
		if ((localStorage.getItem(SENT_KEY) ?? EMPTY) === body) return;
		const res = await fetch('/api/cart', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body,
			keepalive: true
		});
		if (res.ok) localStorage.setItem(SENT_KEY, body);
	} catch {
		// Only a report: the cart works without it.
	}
}
