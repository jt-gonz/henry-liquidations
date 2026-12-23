/**
 * Whether the store can take real payments. Only a production deployment on a
 * Stripe test key counts as "no": previews and local dev keep test checkout.
 * Returns a boolean only, so the key never leaves the server.
 *
 * @param {string | undefined} secretKey STRIPE_SECRET_KEY
 * @param {string | undefined} vercelEnv VERCEL_ENV
 * @returns {boolean}
 */
export function canTakeRealPayments(secretKey, vercelEnv) {
	return !(vercelEnv === 'production' && /^(sk|rk)_test_/.test(secretKey ?? ''));
}
