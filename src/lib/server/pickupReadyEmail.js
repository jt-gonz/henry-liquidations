/**
 * The "your order is ready for pickup" email. Kept free of SvelteKit imports
 * so it can be unit tested.
 */
import { STORE_ADDRESS, STORE_PHONE_DISPLAY } from '../constants/delivery.js';
import {
	NO_REPLY,
	callUsHtml,
	emailPage,
	heading,
	holidayHourLines,
	list,
	regularHourLines
} from './emailLayout.js';
import { escapeHtml } from './escapeHtml.js';

const SUBJECT = "Your order is ready for pickup at Henry's Liquidation Store";

/**
 * Leaves out the "replies aren't read" line when `ownMailbox` is set, for mail
 * sent from an inbox the store reads (Gmail, or staff's own email app).
 *
 * @param {{ items: { name: string, quantity: number }[], now?: Date, ownMailbox?: boolean }} params
 * @returns {{ subject: string, html: string, text: string }}
 */
export function renderPickupReadyEmail({ items, now = new Date(), ownMailbox = false }) {
	const itemLines = items.map((i) => `${i.name} (quantity: ${i.quantity})`);
	const hours = regularHourLines();
	const holidays = holidayHourLines(now);
	const intro = "Your order is ready for pickup at Henry's Liquidation Store.";
	const photoId = 'Please bring a photo ID.';

	const text = [
		intro,
		'',
		'Your items:',
		...itemLines.map((l) => `- ${l}`),
		'',
		'Pickup address:',
		STORE_ADDRESS,
		'',
		'Regular hours:',
		...hours,
		...(holidays.length ? ['', 'Holiday hours:', ...holidays] : []),
		'',
		photoId,
		`Questions? Call us at ${STORE_PHONE_DISPLAY}.`,
		...(ownMailbox ? [] : [NO_REPLY])
	].join('\n');

	const html =
		emailPage(`<p style="font-size:18px;font-weight:700;margin:0;">${escapeHtml(intro)}</p>
${heading('Your items')}
${list(itemLines)}
${heading('Pickup address')}
<p style="margin:0;">${escapeHtml(STORE_ADDRESS)}</p>
${heading('Regular hours')}
${list(hours)}
${holidays.length ? `${heading('Holiday hours')}\n${list(holidays)}` : ''}
<p style="margin:24px 0 0 0;">${photoId}</p>
${callUsHtml()}
${ownMailbox ? '' : `<p style="margin:8px 0 0 0;">${NO_REPLY}</p>`}`);

	return { subject: SUBJECT, html, text };
}
