/**
 * How a chat's state reads on the admin pages.
 * @param {string} status
 * @returns {{ tone: 'good' | 'warn' | 'bad' | 'neutral', text: string }}
 */
export function chatStatus(status) {
	if (status === 'waiting') return { tone: 'warn', text: 'Wants a person' };
	if (status === 'human') return { tone: 'good', text: 'You are in this chat' };
	if (status === 'closed') return { tone: 'neutral', text: 'Ended' };
	return { tone: 'neutral', text: 'Assistant' };
}

/** Store time, whatever the server or phone is set to. @param {string} date */
export const chatTime = (date) =>
	new Date(date).toLocaleString('en-US', {
		timeZone: 'America/Indiana/Indianapolis',
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
