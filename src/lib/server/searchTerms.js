/**
 * Turns a shopper's search into groups: a product must satisfy every group
 * (AND), and may satisfy it through any of the group's alternatives (OR).
 * Patterns are Postgres regexes for `~*`, where `\m` and `\M` mark the start
 * and end of a word, so "range" never matches "orange".
 */

/**
 * @typedef {Object} SearchGroup
 * @property {string} pattern Regex for the product name (and description).
 * @property {boolean} inDescription Product-type words skip the description,
 *   which often mentions other products ("fits any sofa").
 * @property {string | null} category Regex for the category value.
 */

const MAX_GROUPS = 8;

const FILLER = new Set(
	'a an and any are at buy cheap do for from have i in is it me my need of on or sale set sets size some the to w want with you your'.split(
		' '
	)
);

const SOFA = 'sofas?|couch|couches|sectionals?|love ?seats?';
const WASHER = 'washers?';
const DRYER = 'dryers?';
const FRIDGE = 'fridges?|refrigerators?';
const COOKING = 'stoves?|ovens?|ranges?|cooktops?|cook tops?|stovetops?';
const FURNITURE_CATEGORIES =
	'bedrooms?(_collection)?|living_rooms?(_collection)?|dining(_rooms?|_collection)?|occasional(_collection)?';

/**
 * @type {{ words: string, match: string, category?: string, inDescription?: boolean }[]}
 * `words` lists what a shopper might type, comma separated.
 */
const CONCEPTS = [
	{ words: 'sofa,sofas,couch,couches', match: SOFA },
	{ words: 'sectional,sectionals', match: 'sectionals?' },
	{ words: 'loveseat,loveseats,love seat,love seats', match: 'love ?seats?' },
	{
		words: 'recliner,recliners,reclining',
		match: 'recliners?|reclining',
		category: 'recliners?(_collection)?'
	},
	{ words: 'chair,chairs', match: 'chairs?|recliners?|gliders?' },
	{
		words: 'washer,washers,washing machine,washing machines,washer machine,washer machines',
		match: WASHER
	},
	{ words: 'dryer,dryers', match: DRYER },
	{ words: 'laundry', match: `${WASHER}|${DRYER}` },
	{
		// Common misspellings too, so they find the same listings.
		words:
			'fridge,fridges,refrigerator,refrigerators,frige,friges,refridgerator,refridgerators,refrigirator,refrigirators,refrigerater,refrigeraters,refridge,refrig',
		match: FRIDGE
	},
	{ words: 'freezer,freezers', match: 'freezers?' },
	{
		words:
			'stove,stoves,oven,ovens,range,ranges,cooktop,cooktops,cook top,cook tops,stovetop,stovetops,stove top,stove tops',
		match: COOKING
	},
	{ words: 'kitchen', match: `kitchen|${FRIDGE}|${COOKING}|freezers?|dishwashers?|microwaves?` },
	{ words: 'bed,beds', match: 'beds?|bedframes?|headboards?' },
	// Bed sizes go by the name only: descriptions list sizes of other items.
	{ words: 'queen', match: 'queen' },
	{ words: 'king', match: 'king' },
	{ words: 'mattress,mattresses', match: 'mattress|mattresses' },
	{
		words: 'bedroom,bedrooms,bed room,bed rooms',
		match: 'bedrooms?|bed rooms?',
		category: 'bedrooms?(_collection)?'
	},
	{
		words: 'living room,living rooms,livingroom,livingrooms',
		match: 'living ?rooms?',
		category: 'living_rooms?(_collection)?'
	},
	{
		words: 'dining,dining room,dining rooms,diningroom',
		match: 'dining',
		category: 'dining(_rooms?|_collection)?'
	},
	{ words: 'dresser,dressers', match: 'dressers?' },
	{ words: 'nightstand,nightstands,night stand,night stands', match: 'night ?stands?' },
	{ words: 'chest,chests', match: 'chests?' },
	{ words: 'mirror,mirrors', match: 'mirrors?' },
	{ words: 'pillow,pillows', match: 'pillows?' },
	{ words: 'table,tables', match: 'tables?' },
	{ words: 'appliance,appliances', match: 'appliances?', category: 'appliances?' },
	{ words: 'furniture', match: 'furniture', category: FURNITURE_CATEGORIES },
	// Furniture is the new stock; appliances are used.
	{ words: 'new', match: 'new', category: FURNITURE_CATEGORIES, inDescription: true },
	// Only a name can vouch for gas: we must not offer an electric dryer as gas.
	{ words: 'gas', match: 'gas' }
];

/** @type {Map<string, (typeof CONCEPTS)[number]>} */
const BY_PHRASE = new Map(
	CONCEPTS.flatMap((concept) => concept.words.split(',').map((word) => [word, concept]))
);

/** Strips a simple plural so a prefix match covers both forms. @param {string} word */
function stem(word) {
	if (word.length > 4 && /(ch|sh|ss|x)es$/.test(word)) return word.slice(0, -2);
	if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3);
	if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
	return word;
}

/**
 * @param {string} query
 * @returns {SearchGroup[]} Empty when the query has nothing searchable in it.
 */
export function parseSearchTerms(query) {
	// Only letters and digits survive, so words need no regex escaping.
	const tokens =
		query
			.toLowerCase()
			.replace(/['’]/g, '')
			.match(/[\p{L}\p{N}]+/gu) ?? [];

	/** @type {Map<string, SearchGroup>} */
	const groups = new Map();
	let sawSet = false;

	for (let i = 0; i < tokens.length && groups.size < MAX_GROUPS; i++) {
		const pair = `${tokens[i]} ${tokens[i + 1]}`;
		const phrase = BY_PHRASE.has(pair) ? pair : tokens[i];
		if (phrase === pair) i++;

		const concept = BY_PHRASE.get(phrase);
		if (concept) {
			groups.set(concept.match, {
				pattern: `\\m(${concept.match})\\M`,
				inDescription: concept.inDescription ?? false,
				category: concept.category ? `(^|_)(${concept.category})($|_)` : null
			});
		} else if (phrase === 'set' || phrase === 'sets') {
			sawSet = true;
		} else if (!FILLER.has(phrase)) {
			// Unknown words (colors, materials, brands) match from the start of a
			// word, so suggestions work while the shopper is still typing.
			const root = stem(phrase);
			groups.set(root, {
				pattern: `\\m${root}`,
				inDescription: true,
				category: `(^|_)${phrase}($|_)`
			});
		}
	}

	// "set" narrows nothing next to other words, but alone it is the search.
	if (groups.size === 0 && sawSet) {
		return [{ pattern: '\\m(sets?|combo)\\M', inDescription: false, category: null }];
	}

	return [...groups.values()];
}
