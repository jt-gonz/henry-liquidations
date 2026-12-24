/**
 * The store sells fridges and stoves even when none is listed online, so a
 * search for one should then send the shopper to the phone instead of coming
 * up empty. A listed one ends the notice for its kind.
 * No $lib or $app imports: plain `node --test` loads this file.
 */

// Loose on purpose: the search log is full of half-typed and misspelled words
// ("refr", "refridgera", "stov", "electricstove"). The exceptions keep out
// Friday, refresh and Frigidaire, which also makes washers.
const FRIDGE = /\b(frid(?!a)\w*|frig(es?|d\w*)?|refr(?!es|a)\w*)\b/i;
// Not sold on their own (owner), but most fridges have one.
const FREEZER = /\bfreez\w*\b/i;
const STOVE = /\b(gas|electric)?(stov\w*|ovens?|ranges?|cook[\s-]*tops?)\b/i;

// "loveseat with fridge" is a real furniture search (console fridges).
const FURNITURE =
	/\b(sofas?|couch(es)?|love[\s-]*seats?|sectionals?|recliners?|reclining|chairs?|consoles?|tables?)\b/i;

// Not confirmed as things the store sells, though they share a stove word.
const UNCONFIRMED = /\b(microwaves?|toasters?|range[\s-]*hoods?)\b/i;

/**
 * @param {string | null | undefined} search
 * @param {({ name?: string | null, category?: string | null } | null)[] | null | undefined} products
 *   What the search returned; a real listing there makes the notice unneeded.
 * @returns {{ heading: string, body: string } | null}
 */
export function inStoreNotice(search, products) {
	const query = search ?? '';
	if (FURNITURE.test(query) || UNCONFIRMED.test(query)) return null;

	// The category check keeps a loveseat with a fridge from counting.
	const listed = (/** @type {RegExp} */ words) =>
		(products ?? []).some((product) => {
			const name = product?.name ?? '';
			return (
				/appliance/i.test(product?.category ?? '') && words.test(name) && !UNCONFIRMED.test(name)
			);
		});

	const fridges = FRIDGE.test(query) && !listed(FRIDGE);
	const stoves = STOVE.test(query) && !listed(STOVE);

	if (fridges || stoves) {
		const kinds = [fridges && 'fridges', stoves && 'stoves'].filter(Boolean).join(' and ');
		return { heading: `We sell ${kinds} at the store.`, body: "Call for what's in stock." };
	}

	if (FREEZER.test(query) && !FRIDGE.test(query) && !listed(FREEZER)) {
		return {
			heading: "We don't sell freezers on their own.",
			body: "We do sell fridges at the store. Call for what's in stock."
		};
	}
	return null;
}
