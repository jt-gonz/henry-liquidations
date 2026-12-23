/**
 * Admin authorization.
 *
 * Being signed in to Supabase is NOT enough to use /admin: the anon key is
 * public, so if email sign-ups are ever enabled anyone could create an
 * account. A user is an admin only if:
 *   - their Supabase `app_metadata.role` is "admin" (only settable with the
 *     service-role key or the dashboard, never by the user), or
 *   - their email is listed in the ADMIN_EMAILS env var (comma-separated).
 *
 * With neither configured, nobody is an admin (fails closed).
 */

/**
 * @param {string | undefined | null} raw Comma-separated email list.
 * @returns {Set<string>}
 */
export function parseAdminEmails(raw) {
	return new Set(
		(raw ?? '')
			.split(',')
			.map((e) => e.trim().toLowerCase())
			.filter(Boolean)
	);
}

/**
 * Whether a request is for a page or action that only an admin may use.
 *
 * Goes by the route SvelteKit matched, not the address as typed: the two can
 * be written differently, and only the route says which code will run.
 *
 * @param {{ route: { id: string | null }, url: URL }} event
 */
export function needsAdmin({ route, url }) {
	return /^\/admin(\/|$)/.test(route.id ?? url.pathname);
}

/**
 * @param {{ email?: string | null, app_metadata?: Record<string, any> } | null | undefined} user
 * @param {string | undefined | null} adminEmailsEnv
 */
export function isAdminUser(user, adminEmailsEnv) {
	if (!user) return false;
	if (user.app_metadata?.role === 'admin') return true;
	const email = user.email?.trim().toLowerCase();
	if (!email) return false;
	return parseAdminEmails(adminEmailsEnv).has(email);
}
