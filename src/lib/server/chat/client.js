import Anthropic from '@anthropic-ai/sdk';
import { env } from '$env/dynamic/private';

/** The chat button only shows once the key is set. */
export const chatEnabled = () => !!env.ANTHROPIC_API_KEY;

/** @type {Anthropic | null} */
let client = null;

export function anthropic() {
	client ??= new Anthropic({
		apiKey: env.ANTHROPIC_API_KEY,
		// Someone is waiting on the answer, so give up early and say to call.
		timeout: 25_000,
		maxRetries: 1
	});
	return client;
}
