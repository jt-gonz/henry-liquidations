import { getActiveCategories } from '$lib/server/categories.js';

/**
 * Root layout data shared by every page.
 *
 * `isAdmin` lets the storefront header show an "Admin" shortcut to a
 * signed-in admin. `locals.user` is only set for admins (see
 * hooks.server.js and $lib/server/auth.js); nothing else about the user is
 * sent to the page.
 *
 * `navCategories` fills the header menu and footer.
 *
 * @type {import('./$types').LayoutServerLoad}
 */
export async function load({ locals }) {
	const categories = await getActiveCategories();
	return {
		isAdmin: !!locals.user,
		navCategories: categories
			.filter((c) => c.slug)
			.map((c) => ({ slug: /** @type {string} */ (c.slug), label: c.label }))
	};
}
