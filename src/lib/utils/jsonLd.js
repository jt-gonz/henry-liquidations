/**
 * Serialize data for an inline <script type="application/ld+json"> tag.
 *
 * JSON.stringify does not escape `<`, so a product name or description
 * containing `</script>` would close the tag and let the rest run as HTML.
 * Escaping `<`, `>`, `&` and the JS line separators as \uXXXX keeps the JSON
 * valid and makes breaking out of the tag impossible.
 *
 * @param {unknown} data
 * @returns {string}
 */
export function jsonLd(data) {
	return JSON.stringify(data)
		.replace(/</g, '\\u003c')
		.replace(/>/g, '\\u003e')
		.replace(/&/g, '\\u0026')
		.replace(/\u2028/g, '\\u2028')
		.replace(/\u2029/g, '\\u2029');
}
