/**
 * Make a product description safe to render with {@html}.
 *
 * Descriptions come from the database (admin edits and catalog imports), so
 * they are untrusted. Everything is HTML-escaped first, then only a tiny
 * allowlist of bare formatting tags is restored: <strong>, <b>, <em>, <i>
 * (older imports used <strong> for **bold**). <br> becomes a newline, which
 * the container's `whitespace-pre-line` renders. No attributes survive, so
 * there is no way to attach event handlers, links or styles.
 *
 * Also keeps the old display behaviour of starting each " - " item on its
 * own line.
 *
 * @param {string | null | undefined} desc
 * @returns {string}
 */
export function formatDescriptionHtml(desc) {
	if (!desc) return '';
	const escaped = String(desc)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

	return escaped
		.replace(/&lt;br\s*\/?&gt;/gi, '\n')
		.replace(/&lt;(\/?)(strong|b|em|i)&gt;/gi, (_m, slash, tag) => `<${slash}${tag.toLowerCase()}>`)
		.replace(/([^\n])\s*-\s/g, '$1\n- ');
}

/**
 * Catalog descriptions are one comma-separated run of features, often ending
 * with the product name again in capitals. Returns the features as a list, or
 * null when the text reads as ordinary sentences and should stay as it is.
 *
 * @param {string | null | undefined} desc
 * @param {string} name
 * @returns {string[] | null}
 */
export function splitFeatures(desc, name) {
	if (!desc || /[<>]/.test(desc) || /[a-z]{2}\.(\s|$)/.test(desc)) return null;
	const lines = desc
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line && line.toLowerCase() !== name.trim().toLowerCase());
	const features = lines
		.join(', ')
		.split(',')
		.map((f) => f.trim())
		.filter(Boolean);
	return features.length >= 3 ? features : null;
}
