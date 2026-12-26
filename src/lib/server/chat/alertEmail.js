/** The email that tells the store a chat needs a person. */
import { escapeHtml } from '../escapeHtml.js';

/**
 * @param {{
 *   kind: 'person' | 'contact',
 *   url: string,
 *   chat: { preview: string, contact_name: string | null, contact_info: string | null }
 * }} input
 */
export function renderChatAlert({ kind, url, chat }) {
	const subject =
		kind === 'contact'
			? 'A chat customer left their contact details'
			: 'A chat customer wants a person';
	const lines = [
		...(chat.preview ? [`Their last message: "${chat.preview}"`] : []),
		...(chat.contact_info
			? [`Contact: ${[chat.contact_name, chat.contact_info].filter(Boolean).join(', ')}`]
			: [])
	];
	const text = [`${subject}.`, '', ...lines, '', `Open the chat: ${url}`].join('\n');
	const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:24px 16px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#161616;">
<p style="margin:0 0 12px 0;font-size:18px;font-weight:700;">${subject}</p>
${lines.map((l) => `<p style="margin:0 0 12px 0;">${escapeHtml(l)}</p>`).join('\n')}
<p style="margin:20px 0 0 0;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#161616;color:#ffffff;font-weight:700;text-decoration:none;">Open the chat</a></p>
</body></html>`;
	return { subject, text, html };
}
