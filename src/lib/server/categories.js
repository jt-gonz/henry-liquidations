import { supabase } from '#lib/server/supabase.js';

/**
 * How long a server instance reuses the active-categories list before
 * fetching it again. Categories change rarely (admin edits, or a category
 * turning active/inactive as stock comes and goes), and nearly every
 * storefront request needs them, so a short cache saves a database round
 * trip on most page loads while keeping changes visible within a minute.
 */
const CATEGORIES_TTL_MS = 60 * 1000;

/**
 * @typedef {{ id: string, value: string, label: string, slug: string | null, sort_order: number | null }} ActiveCategory
 */

/** @type {{ at: number, promise: Promise<ActiveCategory[]> } | null} */
let cache = null;

/**
 * Active categories, ordered by sort_order — shared by the home page,
 * shop page, product page and the products API.
 *
 * Concurrent callers share one in-flight request. A failed fetch is not
 * cached, so the next request tries again.
 *
 * @returns {Promise<ActiveCategory[]>}
 */
export function getActiveCategories() {
	const now = Date.now();
	if (cache && now - cache.at < CATEGORIES_TTL_MS) return cache.promise;

	const promise = (async () => {
		const { data, error } = await supabase
			.from('categories')
			.select('id, value, label, slug, sort_order')
			.eq('is_active', true)
			.order('sort_order', { ascending: true });
		if (error) throw new Error(error.message);
		return /** @type {ActiveCategory[]} */ (data ?? []);
	})();

	const entry = { at: now, promise };
	cache = entry;
	promise.catch((err) => {
		console.error('Failed to load categories:', err?.message ?? err);
		if (cache === entry) cache = null;
	});
	return promise.catch(() => []);
}

/**
 * Drop the cached list so the next call refetches. Called after admin
 * category edits so this server instance shows them right away (other
 * instances pick them up when their cache expires).
 */
export function clearCategoriesCache() {
	cache = null;
}
