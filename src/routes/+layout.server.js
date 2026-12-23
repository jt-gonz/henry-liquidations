/**
 * Root layout data shared by every page.
 *
 * `isAdmin` lets the storefront header show an "Admin" shortcut to a
 * signed-in admin. `locals.user` is only set for admins (see
 * hooks.server.js and $lib/server/auth.js); nothing else about the user is
 * sent to the page.
 *
 * @type {import('./$types').LayoutServerLoad}
 */
export function load({ locals }) {
	return { isAdmin: !!locals.user };
}
