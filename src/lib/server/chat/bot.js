/**
 * The chat assistant: one customer message in, one answer out. The Claude
 * client is passed in, so scripts/chat.test.js can run without a network.
 */
import { STAFF_PREFIX, systemPrompt } from './prompt.js';
import { TOOLS, runTool } from './tools.js';

export const MODEL = 'claude-haiku-5-5';
const MAX_ROUNDS = 6;
const MAX_HISTORY = 30;
/** Leaves room for the assistant to think before a short answer. */
const MAX_TOKENS = 4000;

/** Store pages the assistant may link to, besides products it looked up. */
const PAGES = ['/shop', '/cart', '/delivery', '/shipping-policy', '/privacy-policy'];

/** @typedef {{ role: string, body: string }} StoredMessage */

/**
 * Saved messages as the assistant sees them. It must start with the customer.
 * @param {StoredMessage[]} stored Oldest first.
 * @returns {import('@anthropic-ai/sdk').Anthropic.MessageParam[]}
 */
export function toHistory(stored) {
	const spoken = stored.filter((m) => m.role !== 'notice').slice(-MAX_HISTORY);
	while (spoken.length && spoken[0].role !== 'customer') spoken.shift();
	return spoken.map((m) => ({
		role: m.role === 'customer' ? 'user' : 'assistant',
		content: m.role === 'staff' ? `${STAFF_PREFIX} ${m.body}` : m.body
	}));
}

/** @param {unknown} value @param {Set<string>} paths */
function collectPaths(value, paths) {
	if (Array.isArray(value)) value.forEach((v) => collectPaths(v, paths));
	else if (value && typeof value === 'object') {
		for (const [key, v] of Object.entries(value)) {
			if (key === 'path' && typeof v === 'string') paths.add(v);
			else collectPaths(v, paths);
		}
	}
}

/**
 * Keeps links to pages that exist and turns any other link into plain text.
 * @param {string} text
 * @param {Set<string>} paths Product paths seen in this chat.
 */
export function cleanAnswer(text, paths) {
	return text
		.replaceAll(STAFF_PREFIX, '')
		.replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) =>
			paths.has(href) || PAGES.includes(href) ? `[${label}](${href})` : label
		)
		.replace(/^[-*] /gm, '• ')
		.trim();
}

/**
 * @param {{
 *   client: import('@anthropic-ai/sdk').Anthropic,
 *   db: any,
 *   stored: StoredMessage[],
 *   askForPerson: () => Promise<Record<string, any>>,
 *   now?: Date
 * }} input
 * @returns {Promise<string>} The answer. Throws if there is none to give.
 */
export async function answer({ client, db, stored, askForPerson, now = new Date() }) {
	const messages = toHistory(stored);
	const system = systemPrompt(now);

	// Links given earlier in this chat stay good.
	/** @type {Set<string>} */
	const paths = new Set();
	for (const m of stored) {
		if (m.role !== 'bot') continue;
		for (const [, href] of m.body.matchAll(/\]\((\/[^)\s]+)\)/g)) paths.add(href);
	}

	for (let round = 0; round < MAX_ROUNDS; round++) {
		const response = await client.messages.create({
			model: MODEL,
			max_tokens: MAX_TOKENS,
			output_config: { effort: 'low' },
			system,
			tools: TOOLS,
			// The last round has to answer with what it has.
			...(round === MAX_ROUNDS - 1 ? { tool_choice: { type: /** @type {const} */ ('none') } } : {}),
			messages
		});

		if (response.stop_reason === 'tool_use') {
			messages.push({ role: 'assistant', content: response.content });
			const calls = response.content.filter((block) => block.type === 'tool_use');
			const results = await Promise.all(
				calls.map(async (call) => {
					const { result, failed } = await runTool(call.name, call.input, { db, askForPerson });
					collectPaths(result, paths);
					return {
						type: /** @type {const} */ ('tool_result'),
						tool_use_id: call.id,
						content: JSON.stringify(result),
						...(failed ? { is_error: true } : {})
					};
				})
			);
			messages.push({ role: 'user', content: results });
			continue;
		}

		const text = response.content
			.map((block) => (block.type === 'text' ? block.text : ''))
			.join('');
		const clean = cleanAnswer(text, paths);
		if (response.stop_reason !== 'end_turn' || !clean) {
			throw new Error(`No usable answer (${response.stop_reason})`);
		}
		return clean;
	}
	throw new Error('No answer after the last lookup');
}
