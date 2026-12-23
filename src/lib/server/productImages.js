import { MISSING_PHOTOS, WHOLE_SET_PHOTO } from '../constants/setPhotos.js';

/** @param {string} url */
const fileName = (url) => url.split('/').pop() ?? '';

/**
 * Returns the product with the photo of the whole set first, when its saved
 * first photo shows less than that (see constants/setPhotos.js).
 *
 * Bundles and items sold on their own always qualify. A single piece of a set,
 * such as a nightstand, keeps its own photo unless `card` says it is standing in
 * for the whole set on a browse card.
 *
 * @template {Record<string, any>} T
 * @param {T} product Needs image_url, set_id and bundle_component_ids.
 * @param {{ card?: boolean }} [options]
 * @returns {T}
 */
export function leadWithWholeSet(product, { card = false } = {}) {
	if (!product?.image_url?.length) return product;
	/** @type {string[]} */
	const images = [...new Set(/** @type {string[]} */ (product.image_url))].filter(
		(url) => !MISSING_PHOTOS.includes(fileName(url))
	);
	const showsWholeSet = card || !!product.bundle_component_ids?.length || product.set_id === null;
	const wanted = showsWholeSet && images[0] ? WHOLE_SET_PHOTO[fileName(images[0])] : undefined;
	const at = wanted ? images.findIndex((url) => fileName(url) === wanted) : -1;
	if (at > 0) images.unshift(...images.splice(at, 1));
	return { ...product, image_url: images };
}

/**
 * Whether a product's first image is likely to actually load. A handful of
 * products have filenames with unencoded commas/spaces that fail to load in
 * the browser — this can't be known for certain without fetching the URL,
 * but it's a cheap, effective heuristic for de-prioritizing the known cases.
 * @param {any} product
 */
export function hasReliableImage(product) {
	const url = product.image_url?.[0];
	if (!url) return false;
	try {
		const filename = decodeURIComponent(url.split('/').pop() ?? '');
		return !/[,\s]/.test(filename);
	} catch {
		return false;
	}
}

/**
 * Sort products with a reliable image first (stable — preserves the
 * original ordering within each group), then take the first `limit`.
 * @param {any[]} products
 * @param {number} limit
 */
export function prioritizeImages(products, limit) {
	return [...products]
		.sort((a, b) => Number(hasReliableImage(b)) - Number(hasReliableImage(a)))
		.slice(0, limit);
}
