/**
 * Splits a chat message into text, bold and link parts, so it can be shown
 * without ever putting its text into the page as HTML. Only links to our own
 * pages become links.
 *
 * @param {string} body
 * @returns {{ kind: 'text' | 'bold' | 'link', text: string, href?: string }[]}
 */
export function chatParts(body) {
	/** @type {ReturnType<typeof chatParts>} */
	const parts = [];
	let last = 0;
	for (const m of body.matchAll(/\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)|\*\*([^*]+)\*\*/g)) {
		if (m.index > last) parts.push({ kind: 'text', text: body.slice(last, m.index) });
		if (m[2]) parts.push({ kind: 'link', text: m[1].replaceAll('**', ''), href: m[2] });
		else {
			// A bold link: "**[Name](/path)**" is matched here with the link inside.
			const link = m[3].match(/^\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)$/);
			parts.push(
				link ? { kind: 'link', text: link[1], href: link[2] } : { kind: 'bold', text: m[3] }
			);
		}
		last = m.index + m[0].length;
	}
	if (last < body.length) parts.push({ kind: 'text', text: body.slice(last) });
	return parts;
}
