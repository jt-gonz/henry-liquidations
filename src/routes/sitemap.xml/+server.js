import { supabase } from '$lib/server/supabase.js';
import { BUILT_IN_SHELVES } from '$lib/constants/shop.js';

/** @param {string} path @param {string} [lastmod] */
function urlEntry(path, lastmod) {
	return `\t<url>\n\t\t<loc>${path}</loc>\n${lastmod ? `\t\t<lastmod>${lastmod}</lastmod>\n` : ''}\t</url>`;
}

/**
 * Supabase (PostgREST) returns at most 1,000 rows per request by default,
 * so a single unpaged query would silently drop every product past the
 * first 1,000. Page through in chunks until a short page comes back.
 *
 * @template T
 * @param {(from: number, to: number) => PromiseLike<{ data: T[] | null, error: any }>} fetchPage
 * @returns {Promise<T[]>}
 */
async function fetchAllRows(fetchPage) {
	const PAGE = 1000;
	/** @type {T[]} */
	const rows = [];
	for (let from = 0; ; from += PAGE) {
		const { data, error } = await fetchPage(from, from + PAGE - 1);
		if (error) {
			console.error('Sitemap query failed:', error.message);
			break;
		}
		rows.push(...(data ?? []));
		if (!data || data.length < PAGE) break;
	}
	return rows;
}

/**
 * Dynamically generated sitemap — every product, every category landing
 * page, and the static content pages. Crawlers don't need to scroll
 * through /shop's client-side infinite scroll to discover products; this
 * hands every product URL directly.
 *
 * Products that belong to a set are listed once, as the set's own page.
 * Their individual URLs 301-redirect there (see product/[slug]), and
 * search engines treat redirecting URLs in a sitemap as errors.
 *
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ url }) {
	const origin = url.origin;

	const [products, sets, { data: categories }] = await Promise.all([
		fetchAllRows((from, to) =>
			supabase
				.from('products')
				.select('slug, created_at')
				.is('set_id', null)
				.order('created_at', { ascending: false })
				.order('id', { ascending: false })
				.range(from, to)
		),
		fetchAllRows((from, to) =>
			supabase
				.from('product_sets')
				.select('slug, created_at')
				.order('created_at', { ascending: false })
				.order('id', { ascending: false })
				.range(from, to)
		),
		supabase.from('categories').select('slug').eq('is_active', true).not('slug', 'is', null)
	]);

	// Listing pages change whenever the newest product does — reuse that as
	// their lastmod rather than tracking a separate "page last changed" date.
	const newestProductDate = [products[0]?.created_at, sets[0]?.created_at]
		.filter(Boolean)
		.sort()
		.pop()
		?.slice(0, 10);

	const staticEntries = [
		urlEntry(`${origin}/`, newestProductDate),
		urlEntry(`${origin}/shop`, newestProductDate),
		urlEntry(`${origin}/shipping-policy`),
		urlEntry(`${origin}/delivery`),
		urlEntry(`${origin}/privacy-policy`)
	];

	const categoryEntries = [
		...(categories ?? []).map((c) => urlEntry(`${origin}/shop/${c.slug}`, newestProductDate)),
		...BUILT_IN_SHELVES.map((s) => urlEntry(`${origin}/shop/${s.slug}`, newestProductDate))
	];

	const productEntries = [...sets, ...products].map((p) =>
		urlEntry(`${origin}/product/${p.slug}`, p.created_at?.slice(0, 10))
	);

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticEntries, ...categoryEntries, ...productEntries].join('\n')}
</urlset>
`;

	return new Response(body, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			// Crawlers fetch this often and it reads every product. Let
			// Vercel's CDN serve it for an hour (and a stale copy for a day
			// while it refreshes) instead of re-querying on every crawl.
			'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400'
		}
	});
}
