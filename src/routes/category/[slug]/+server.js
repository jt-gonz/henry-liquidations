import { redirect } from '@sveltejs/kit';
import { getActiveCategories } from '#lib/server/categories.js';
import { legacyShopPath } from '#lib/utils/legacyRedirect.js';

// URL from the store's previous website.
export async function GET({ params }) {
	const categories = await getActiveCategories();
	redirect(
		301,
		legacyShopPath(
			params.slug,
			categories.map((c) => c.slug)
		)
	);
}
