import { waitUntil } from '@vercel/functions';

/**
 * Run best-effort work (analytics inserts, logging) without making the
 * visitor wait for it.
 *
 * A plain unawaited promise isn't guaranteed to finish once a serverless
 * function has sent its response. On Vercel, `waitUntil` keeps the
 * function alive until the promise settles, so the response goes out
 * immediately and the write still completes. Outside Vercel (local dev,
 * `vite preview`) waitUntil is a no-op and the promise simply runs in the
 * long-lived Node process.
 *
 * Errors are caught and logged here so a failed write can never surface
 * as an unhandled rejection.
 *
 * @param {PromiseLike<unknown>} promise
 * @param {string} label Short description used in the error log.
 */
export function runAfterResponse(promise, label) {
	const settled = Promise.resolve(promise).catch((err) => {
		console.error(`Failed to ${label}:`, err);
	});
	try {
		waitUntil(settled);
	} catch {
		// No request context available — the promise still runs.
	}
}
