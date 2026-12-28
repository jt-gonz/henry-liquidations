import { dev } from '$app/environment';
import { PUBLIC_SUPABASE_URL } from '$env/static/public';

/**
 * Responsive product images via Vercel Image Optimization.
 *
 * Product photos live in Supabase Storage at up to ~1600px. Without this,
 * a 300px-wide shop card downloads the full-size file. Vercel's
 * `/_vercel/image` endpoint resizes and re-encodes (WebP) on first request
 * and caches the result on its CDN.
 *
 * Vercel counts one resize per photo per width, and the free plan includes
 * 5,000 a month, so keep this list short: thumbnails, product cards, large
 * photos. The full-size view uses the original file instead.
 *
 * Every width used here must also be listed in `images.sizes` in
 * svelte.config.js — Vercel rejects any other width.
 */
export const IMAGE_WIDTHS = /** @type {const} */ ([192, 640, 1080]);

const QUALITY = 75;

const supabaseOrigin = (() => {
	try {
		return new URL(PUBLIC_SUPABASE_URL).origin;
	} catch {
		return '';
	}
})();

/**
 * Only images in our own Supabase Storage bucket go through the optimizer
 * (it's the only remote host allowed in svelte.config.js). Anything else,
 * and everything in local dev where `/_vercel/image` doesn't exist, is
 * served as-is.
 * @param {string | null | undefined} src
 */
function canOptimize(src) {
	if (dev || !src || !supabaseOrigin) return false;
	return src.startsWith(`${supabaseOrigin}/storage/v1/object/public/`);
}

/**
 * URL for one specific width, e.g. a small thumbnail.
 * @param {string | null | undefined} src
 * @param {number} width One of IMAGE_WIDTHS.
 * @returns {string}
 */
export function imageUrl(src, width) {
	if (!src) return '';
	if (!canOptimize(src)) return src;
	return `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=${QUALITY}`;
}

/**
 * `srcset` covering every allowed width up to `maxWidth`. Pair it with a
 * `sizes` attribute describing how wide the image is displayed so the
 * browser can pick the smallest file that still looks sharp.
 * Returns undefined (no srcset attribute) for images that can't be optimized.
 * @param {string | null | undefined} src
 * @param {number} [maxWidth]
 * @returns {string | undefined}
 */
export function imageSrcset(src, maxWidth = 1080) {
	if (!canOptimize(src)) return undefined;
	return IMAGE_WIDTHS.filter((w) => w <= maxWidth)
		.map((w) => `${imageUrl(src, w)} ${w}w`)
		.join(', ');
}
