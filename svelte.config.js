import adapter from '@sveltejs/adapter-vercel';

/**
 * Product photos are served from Supabase Storage. Allow Vercel Image
 * Optimization to fetch from that bucket only (see src/lib/utils/image.js).
 */
const supabaseHost = (() => {
	try {
		return new URL(process.env.PUBLIC_SUPABASE_URL ?? '').hostname;
	} catch {
		return '';
	}
})();

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		// Microsoft Clarity saves a <link> stylesheet as its address only, and
		// fetches the file separately to draw a recording. When that fetch fails
		// the replay has no styles and the logo and icons fill the screen. It
		// saves <style> contents in the recording itself, so inline the CSS.
		inlineStyleThreshold: Infinity,
		// Root-relative asset addresses. "./_app/..." points at a missing file
		// once a shopper moves from / to /product/... without a full page load.
		paths: { relative: false },
		adapter: adapter({
			runtime: 'nodejs22.x',
			images: {
				// Must include every width in IMAGE_WIDTHS (src/lib/utils/image.js).
				// The site no longer asks for 96, 384, 828 or 1600. They stay allowed
				// so pages already open in a browser keep their photos.
				sizes: [96, 192, 384, 640, 828, 1080, 1600],
				formats: ['image/webp'],
				// Admin uploads get a new file name every time, so resized
				// copies can be cached for a long while (31 days).
				minimumCacheTTL: 60 * 60 * 24 * 31,
				domains: supabaseHost ? [supabaseHost] : [],
				remotePatterns: [
					{
						protocol: 'https',
						hostname: '^[a-z0-9-]+\\.supabase\\.co$',
						pathname: '^/storage/v1/object/public/.*$'
					}
				]
			}
		})
	}
};

export default config;
