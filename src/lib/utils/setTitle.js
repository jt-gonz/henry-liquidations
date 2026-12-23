import { COLOR_NAMES } from '../constants/colors.js';

/**
 * "Power Reclining Sofa, Power Reclining Loveseat, Power Relining Chair" reads
 * as "Power Reclining Sofa, Loveseat & Chair". Any other name is returned as is.
 * @param {string} name
 */
export function shortenPieces(name) {
	const pieces = name
		.replace(/\bRelining\b/g, 'Reclining')
		.split(',')
		.map((p) => p.trim());
	const style = pieces[0].replace(/\s*\S+$/, '');
	if (pieces.length < 2 || !style || !pieces.every((p) => p.startsWith(`${style} `))) return name;
	const kinds = pieces.map((p) => p.slice(style.length + 1));
	return `${style} ${kinds.slice(0, -1).join(', ')} & ${kinds.at(-1)}`;
}

/**
 * Card title for a set. A set's own name is used unless it is only a catalog
 * code ("Living Room Set (U105)"); then the listing's color and pieces are.
 * @param {{ setName?: string | null, name: string, colors?: string[] | null, isBundle: boolean }} listing
 */
export function setTitle({ setName, name, colors, isBundle }) {
	if (setName && !setName.includes('(')) return setName;
	const color = (colors ?? [])
		.map((hex) => COLOR_NAMES[hex.toUpperCase()])
		.filter(Boolean)
		.join('/');
	const pieces = isBundle ? shortenPieces(name) : (setName?.replace(/\s*\(.*\)/, '') ?? name);
	return `${color} ${pieces}`.trim();
}
