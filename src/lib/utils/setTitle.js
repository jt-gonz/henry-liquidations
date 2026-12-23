import { COLOR_NAMES } from '../constants/colors.js';

/**
 * Catalog names are cut at 60 or 100 characters, which leaves "..., And" or
 * "Wireles..." at the end. Drops the unfinished part.
 * @param {string} name
 */
export function tidyName(name) {
	const whole = /\.\.\.$/.test(name) ? name.replace(/[\s,/&][^\s,/&]*\.\.\.$/, '') : name;
	return whole.replace(/(\s*(,|&|\bw\/|\band|\bwith)\s*)+$/i, '') || name;
}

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
	if (pieces.length < 2 || !style || !pieces.every((p) => p.startsWith(`${style} `))) {
		return tidyName(name);
	}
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

const KIND = /\b(sectional|sofa|loveseat|recliner|chair|ottoman)s?\b/gi;

/** @param {string} name @returns {string[]} */
const kindsIn = (name) =>
	(name.match(KIND) ?? []).map((k) => k[0].toUpperCase() + k.slice(1).toLowerCase());

/**
 * Which piece of furniture each single piece of a set is, by id. Some catalog
 * names say it last or were cut before it, so a missing one is worked out from
 * the set's bundles: "Sofa & Loveseat" minus the known loveseat is the sofa.
 * Pieces that stay uncertain are left out.
 *
 * @param {{ id: string, name: string, bundle_component_ids?: string[] | null }[]} members
 * @returns {Map<string, string>}
 */
export function pieceKinds(members) {
	/** @type {Map<string, string>} */
	const kinds = new Map();
	for (const m of members) {
		const found = m.bundle_component_ids?.length ? [] : kindsIn(m.name);
		if (found.length === 1) kinds.set(m.id, found[0]);
	}
	const bundles = members.filter((m) => m.bundle_component_ids?.length);
	for (let pass = 0; pass < bundles.length; pass++) {
		for (const bundle of bundles) {
			const left = kindsIn(bundle.name);
			const ids = bundle.bundle_component_ids ?? [];
			if (left.length !== ids.length) continue;
			const unknown = ids.filter((id) => {
				const at = left.indexOf(kinds.get(id) ?? '');
				if (at >= 0) left.splice(at, 1);
				return !kinds.has(id);
			});
			if (unknown.length === 1 && left.length === 1) kinds.set(unknown[0], left[0]);
		}
	}
	return kinds;
}
