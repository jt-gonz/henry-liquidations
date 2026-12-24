/**
 * Item condition derived from product category.
 * Owner rule: appliances are USED, furniture is NEW.
 *
 * Categories come from the `categories` table / `products.category` (the
 * supplier taxonomy, e.g. "APPLIANCES", "LIVING ROOM COLLECTION", Bedrooms,
 * Occasional...). Anything not recognised as appliance or furniture returns
 * null so no badge (and no JSON-LD itemCondition) is shown rather than a
 * wrong one.
 *
 * TODO(owner): confirm the full list of furniture category names; extend
 * FURNITURE_PATTERN when new categories are added. Non-furniture categories
 * such as supplies/accessories intentionally return null.
 */

const APPLIANCE_PATTERN = /appliance/;
const FURNITURE_PATTERN =
	/bedroom|bunk bed|day bed|living room|dining|occasional|accent|recliner|tv stand|sofa|sectional|stool|furniture/;

/**
 * @param {string | null | undefined} category
 * @returns {{ label: 'Used' | 'New', schema: string } | null}
 */
export function conditionForCategory(category) {
	if (!category) return null;
	const c = category
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
	if (APPLIANCE_PATTERN.test(c)) {
		return { label: 'Used', schema: 'https://schema.org/UsedCondition' };
	}
	if (FURNITURE_PATTERN.test(c)) {
		return { label: 'New', schema: 'https://schema.org/NewCondition' };
	}
	return null;
}

const SCRATCH_AND_DENT = /\bscratch(ed)?\s*(and|&|n)\s*dent(ed)?\b/i;

/**
 * Condition of one listing. Appliances count as used unless the store's own
 * listing text says scratch and dent.
 *
 * @param {{ category?: string | null, description?: string | null, name?: string | null }} product
 * @returns {{ label: 'Used' | 'New' | 'Scratch and dent', schema: string } | null}
 */
export function conditionForProduct(product) {
	const condition = conditionForCategory(product.category);
	if (
		condition?.label === 'Used' &&
		SCRATCH_AND_DENT.test(`${product.name ?? ''} ${product.description ?? ''}`)
	) {
		return { label: 'Scratch and dent', schema: 'https://schema.org/DamagedCondition' };
	}
	return condition;
}

/**
 * The condition shown on a product card. New is the default there, so only
 * the others are worth the space.
 *
 * @param {Parameters<typeof conditionForProduct>[0]} product
 */
export function cardCondition(product) {
	const label = conditionForProduct(product)?.label;
	return label === 'New' ? null : (label ?? null);
}
