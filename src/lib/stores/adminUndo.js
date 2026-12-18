import { writable, get } from 'svelte/store';
import { browser } from '$app/environment';

/**
 * Storefront admin deletes with an undo window.
 *
 * Deleting from a shop or product page hides the product straight away
 * and shows an "Undo" toast, but the delete request is only sent once the
 * window closes. Undo therefore just cancels it: nothing is ever
 * re-inserted. If the admin leaves the site before the window closes,
 * pending deletes are sent right away with `keepalive` so they still
 * happen.
 */

export const UNDO_WINDOW_MS = 8000;

/**
 * @typedef {{ id: string, name: string, timer: ReturnType<typeof setTimeout> }} PendingDelete
 */

/** Products hidden on the storefront because a delete is pending or done. */
export const hiddenProductIds = writable(/** @type {Set<string>} */ (new Set()));

/** Deletes still inside their undo window, oldest first. */
export const pendingDeletes = writable(/** @type {PendingDelete[]} */ ([]));

/** The last delete that failed on the server, for the toast to report. */
export const deleteError = writable(/** @type {string | null} */ (null));

/** @param {string} id @param {boolean} hidden */
function setHidden(id, hidden) {
	hiddenProductIds.update((s) => {
		const next = new Set(s);
		if (hidden) next.add(id);
		else next.delete(id);
		return next;
	});
}

/** @param {string} id */
async function sendDelete(id, keepalive = false) {
	pendingDeletes.update((list) => list.filter((p) => p.id !== id));
	try {
		const res = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'delete' }),
			keepalive
		});
		if (!res.ok) {
			const body = await res.json().catch(() => ({}));
			throw new Error(body.error ?? `Delete failed (${res.status}).`);
		}
	} catch (e) {
		// Bring the product back so the page doesn't lie about it.
		setHidden(id, false);
		deleteError.set(e instanceof Error ? e.message : 'Delete failed.');
	}
}

/**
 * Hide a product now and delete it when the undo window closes.
 * @param {string} id
 * @param {string} name
 */
export function scheduleDelete(id, name) {
	if (get(pendingDeletes).some((p) => p.id === id)) return;
	deleteError.set(null);
	setHidden(id, true);
	const timer = setTimeout(() => sendDelete(id), UNDO_WINDOW_MS);
	pendingDeletes.update((list) => [...list, { id, name, timer }]);
}

/** @param {string} id */
export function undoDelete(id) {
	const pending = get(pendingDeletes).find((p) => p.id === id);
	if (!pending) return;
	clearTimeout(pending.timer);
	pendingDeletes.update((list) => list.filter((p) => p.id !== id));
	setHidden(id, false);
}

/** Send every pending delete now (used when the page is closing). */
export function flushPendingDeletes() {
	for (const p of get(pendingDeletes)) {
		clearTimeout(p.timer);
		sendDelete(p.id, true);
	}
}

if (browser) {
	window.addEventListener('pagehide', flushPendingDeletes);
}
