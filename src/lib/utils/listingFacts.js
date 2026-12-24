/**
 * Short facts for an appliance, read out of the store's own listing text, so
 * nothing is shown that the listing doesn't say. Furniture gets none.
 * No $lib or $app imports: plain `node --test` loads this file.
 *
 * @param {{ name?: string | null, description?: string | null, category?: string | null }} product
 * @returns {string[]}
 */
export function listingFacts(product) {
	if (!/appliance/i.test(product?.category ?? '')) return [];
	const name = product.name ?? '';
	const text = `${name} ${product.description ?? ''}`;
	const facts = [];

	const washer = /\bwasher/i.test(name) && !/dish\s*washer/i.test(name);
	const dryer = /\bdryer/i.test(name);
	const combo = washer && dryer && /\bcomb(o|ined)\b/i.test(name);
	if (combo) facts.push('All-in-one');

	const electric = /\belectric\b/i.test(text);
	const gas = /\bgas\b/i.test(text);
	if (dryer && electric !== gas) facts.push(electric ? 'Electric' : 'Gas');

	// In a washer and dryer set a size could be either machine's, so leave it out.
	const sizes = [...text.matchAll(/(\d+(?:\.\d+)?)\s*cu\.?\s*ft/gi)].map((m) => m[1]);
	if (new Set(sizes).size === 1 && (combo || !(washer && dryer))) facts.push(`${sizes[0]} cu. ft.`);

	const warranty = text.match(/\b(\d+)[\s-]*(day|year)[’']?s?[’']?\s+warranty\b/i);
	if (warranty) facts.push(`${warranty[1]}-${warranty[2].toLowerCase()} warranty`);

	return facts;
}

/**
 * Whether a listing's card shows a photo of a whole room. Those photos are wide,
 * so their cards are too. Single pieces found by search keep the square card.
 * @param {{ category?: string | null, is_primary_listing?: boolean | null, bundle_component_ids?: string[] | null }} product
 */
export function hasRoomPhoto(product) {
	return (
		['BEDROOMS', 'LIVING_ROOMS'].includes(product.category ?? '') &&
		(!!product.is_primary_listing || !!product.bundle_component_ids?.length)
	);
}
