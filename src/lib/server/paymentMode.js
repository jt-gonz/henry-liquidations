/**
 * Whether the store can take real payments. A production deployment needs a
 * recognisable live key; anything else (test, sandbox, mistyped or missing)
 * counts as "no", so shoppers see "Call to order" instead of a checkout that
 * fails. Previews and local dev keep test checkout when they have a key. Returns a boolean only, so
 * the key never leaves the server.
 *
 * @param {string | undefined} secretKey STRIPE_SECRET_KEY
 * @param {string | undefined} vercelEnv VERCEL_ENV
 * @returns {boolean}
 */
export function canTakeRealPayments(secretKey, vercelEnv) {
	if (!secretKey) return false;
	return vercelEnv !== 'production' || /^(sk|rk)_live_/.test(secretKey);
}
