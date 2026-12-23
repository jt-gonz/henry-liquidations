import adapter from '@sveltejs/adapter-vercel';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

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

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter({
				runtime: 'nodejs22.x',
				images: {
					// Must match IMAGE_WIDTHS in src/lib/utils/image.js.
					sizes: [96, 192, 384, 640, 828, 1080, 1600],
					formats: ['image/webp'],
					// Admin uploads get a new file name every time, so resized
					// copies can be cached for a long while (30 days).
					minimumCacheTTL: 60 * 60 * 24 * 30,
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
		})
	]
});
