/**
 * What the chat assistant can look up. Everything here is read-only and
 * already public on the store pages; asking for a person is the one action.
 */
import { COLOR_NAMES } from '../../constants/colors.js';
import { conditionForProduct } from '../../constants/condition.js';
import { inStoreNotice } from '../../constants/inStoreAppliances.js';
import { getDeliveryQuote } from '../deliveryQuote.js';
import { buildProductQuery } from '../productFilters.js';
import { withComputedStock } from '../stock.js';

const MAX_RESULTS = 6;
const SELECT =
	'id, name, slug, description, dimensions, price, compare_at_price, category, colors, in_stock, stock_quantity, bundle_component_ids, set_id, product_sets(slug, name, member_count, min_price)';

/** @type {import('@anthropic-ai/sdk').Anthropic.Tool[]} */
export const TOOLS = [
	{
		name: 'search_products',
		description:
			'Search the products listed in the online store, with live prices and stock. Use short product words such as "king bed", "washer" or "gray sectional", in English.',
		input_schema: {
			type: 'object',
			properties: {
				query: { type: 'string', description: 'Product words, in English.' },
				max_price: { type: 'number', description: 'Only products at or under this price.' },
				min_price: { type: 'number', description: 'Only products at or over this price.' },
				sort: { type: 'string', enum: ['newest', 'price_asc', 'price_desc'] }
			},
			required: ['query'],
			additionalProperties: false
		}
	},
	{
		name: 'product_details',
		description:
			'Full details of one product found by search_products: description, size, colors, stock, and the other pieces and bundles sold in the same set, with prices.',
		input_schema: {
			type: 'object',
			properties: {
				path: { type: 'string', description: 'The path search_products returned.' }
			},
			required: ['path'],
			additionalProperties: false
		}
	},
	{
		name: 'delivery_price',
		description: 'The delivery price from the store to a US ZIP code.',
		input_schema: {
			type: 'object',
			properties: { zip: { type: 'string', description: 'A 5-digit ZIP code.' } },
			required: ['zip'],
			additionalProperties: false
		}
	},
	{
		name: 'ask_for_person',
		description:
			'Tell the store that this customer needs a person, and show the customer a form to leave a phone number or email.',
		input_schema: {
			type: 'object',
			properties: {
				reason: { type: 'string', description: 'One sentence on what the customer needs.' }
			},
			required: ['reason'],
			additionalProperties: false
		}
	}
];

/** Same address a product card uses. @param {any} product */
const pathOf = (product) =>
	product.product_sets
		? `/product/${product.product_sets.slug}?item=${product.slug}`
		: `/product/${product.slug}`;

/** @param {any} product */
function stockText(product) {
	if (!product.in_stock) return 'sold out';
	return product.available_quantity == null ? 'in stock' : `${product.available_quantity} in stock`;
}

/** @param {any} product */
function summarize(product) {
	const colors = (product.colors ?? [])
		.map((/** @type {string} */ hex) => COLOR_NAMES[hex.toUpperCase()])
		.filter(Boolean);
	const was = Number(product.compare_at_price);
	return {
		name: product.name,
		path: pathOf(product),
		price: `$${Number(product.price).toFixed(2)}`,
		...(was > Number(product.price) ? { regular_price: `$${was.toFixed(2)}` } : {}),
		stock: stockText(product),
		condition: conditionForProduct(product)?.label,
		...(colors.length ? { colors } : {}),
		...(product.product_sets?.member_count > 1 ? { part_of_set: product.product_sets.name } : {})
	};
}

/**
 * @param {any} db
 * @param {{ query: string, max_price?: number, min_price?: number, sort?: string }} input
 */
async function searchProducts(db, input) {
	/** @param {string} inStock @param {number} limit */
	const run = async (inStock, limit) => {
		const { query } = buildProductQuery(
			db,
			{
				search: input.query,
				minPrice: input.min_price ? String(input.min_price) : '',
				maxPrice: input.max_price ? String(input.max_price) : '',
				inStock,
				sort: input.sort
			},
			{ select: SELECT, count: true }
		);
		const { data, error, count } = await query.limit(limit);
		if (error) throw new Error(error.message);
		return { products: await withComputedStock(db, data ?? []), count: count ?? 0 };
	};

	const found = await run('true', MAX_RESULTS);
	const inStock = found.products.filter((p) => p.in_stock);
	const notice = inStoreNotice(input.query, inStock);
	const note = notice ? { store_note: `${notice.heading} ${notice.body}` } : {};
	if (inStock.length) {
		return { total_in_stock: found.count, products: inStock.map(summarize), ...note };
	}
	const soldOut = (await run('', 3)).products.filter((p) => !p.in_stock);
	return {
		total_in_stock: 0,
		products: [],
		...(soldOut.length ? { sold_out: soldOut.map(summarize) } : {}),
		...note
	};
}

/** @param {any} db @param {string} path */
async function productDetails(db, path) {
	const url = new URL(path, 'https://store.invalid');
	const slug = url.searchParams.get('item') || url.pathname.split('/').pop();
	const { data, error } = await db.from('products').select(SELECT).eq('slug', slug).maybeSingle();
	if (error) throw new Error(error.message);
	if (!data) return { error: 'No product has that path. Search again.' };

	/** @type {any[]} */
	let members = [];
	if (data.set_id) {
		const { data: rows, error: setError } = await db
			.from('products')
			.select(SELECT)
			.eq('set_id', data.set_id)
			.neq('id', data.id)
			.order('price')
			.limit(25);
		if (setError) throw new Error(setError.message);
		members = rows ?? [];
	}
	const [product, ...others] = await withComputedStock(db, [data, ...members]);
	return {
		...summarize(product),
		description: product.description?.slice(0, 1500) || undefined,
		dimensions: product.dimensions ?? undefined,
		...(others.length
			? {
					also_in_this_set: others.map((p) => {
						const { name, path, price, stock } = summarize(p);
						return { name, path, price, stock };
					})
				}
			: {})
	};
}

/**
 * Runs one lookup. A failure becomes an answer the assistant can work with,
 * so a database hiccup never ends the chat.
 *
 * @param {string} name
 * @param {any} input Written by the model, so checked here.
 * @param {{ db: any, askForPerson: () => Promise<Record<string, any>> }} context
 * @returns {Promise<{ result: Record<string, any>, failed?: boolean }>}
 */
export async function runTool(name, input, { db, askForPerson }) {
	try {
		switch (name) {
			case 'search_products':
				if (typeof input?.query !== 'string' || !input.query.trim()) break;
				return {
					result: await searchProducts(db, {
						query: input.query.slice(0, 100),
						max_price: Number(input.max_price) || undefined,
						min_price: Number(input.min_price) || undefined,
						sort: input.sort
					})
				};
			case 'product_details':
				if (typeof input?.path !== 'string') break;
				return { result: await productDetails(db, input.path) };
			case 'delivery_price': {
				const quote = await getDeliveryQuote(input?.zip);
				return {
					result: quote.ok
						? { zip: quote.zip, price: `$${quote.fee}`, distance_miles: quote.miles }
						: { error: quote.error }
				};
			}
			case 'ask_for_person':
				return { result: await askForPerson() };
		}
		return { result: { error: 'That lookup was not understood.' }, failed: true };
	} catch (e) {
		console.error(`Chat lookup ${name} failed:`, e instanceof Error ? e.message : e);
		return {
			result: { error: 'The lookup did not work. Suggest calling the store.' },
			failed: true
		};
	}
}
