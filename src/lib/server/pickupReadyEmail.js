/**
 * The "your order is ready for pickup" email. Kept free of SvelteKit imports
 * so it can be unit tested.
 */
import { STORE_HOURS, holidayHoursStatus } from '../constants/hours.js';
import { STORE_ADDRESS, STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '../constants/delivery.js';
import { escapeHtml } from './escapeHtml.js';

// Same brand colours as reportEmail.js.
const COLORS = { dark: '#2b2420', brown: '#bf5730', bg: '#faf6ef' };

const SUBJECT = "Your order is ready for pickup at Henry's Liquidation Store";

/** @param {string} date 'YYYY-MM-DD' */
const formatDate = (date) =>
	new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
		timeZone: 'UTC',
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});

/** @param {string} time 24-hour 'HH:MM' */
const formatTime = (time) => {
	const [h, m] = time.split(':').map(Number);
	return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

/** @param {import('../constants/hours.js').HolidayEntry} e */
const holidayText = (e) => {
	if (e.closed) return 'Closed';
	if (e.display) return e.display;
	if (e.opens && e.closes) return `${formatTime(e.opens)} – ${formatTime(e.closes)}`;
	return 'Please call';
};

/**
 * Leaves out the "replies aren't read" line when `ownMailbox` is set, for mail
 * sent from an inbox the store reads (Gmail, or staff's own email app).
 *
 * @param {{ items: { name: string, quantity: number }[], now?: Date, ownMailbox?: boolean }} params
 * @returns {{ subject: string, html: string, text: string }}
 */
export function renderPickupReadyEmail({ items, now = new Date(), ownMailbox = false }) {
	const itemLines = items.map((i) => `${i.name} (quantity: ${i.quantity})`);
	const hours = STORE_HOURS.map((h) => `${h.label}: ${h.display}`);
	const holidays = holidayHoursStatus(now).season.map(
		(e) => `${e.label}, ${formatDate(e.date)}: ${holidayText(e)}`
	);
	const intro = "Your order is ready for pickup at Henry's Liquidation Store.";
	const photoId = 'Please bring a photo ID.';
	const noReply = "Replies to this email aren't read, so please call us instead.";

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
		...(ownMailbox ? [] : [noReply])
	].join('\n');

	/** @param {string} title */
	const heading = (title) =>
		`<h2 style="font-size:15px;margin:24px 0 8px 0;color:${COLORS.brown};">${title}</h2>`;
	/** @param {string[]} lines */
	const list = (lines) =>
		`<ul style="margin:0;padding-left:20px;">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`;

	const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 16px;background:${COLORS.bg};color:${COLORS.dark};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;">
<div style="max-width:600px;margin:0 auto;">
<p style="font-size:18px;font-weight:700;margin:0;">${escapeHtml(intro)}</p>
${heading('Your items')}
${list(itemLines)}
${heading('Pickup address')}
<p style="margin:0;">${escapeHtml(STORE_ADDRESS)}</p>
${heading('Regular hours')}
${list(hours)}
${holidays.length ? `${heading('Holiday hours')}\n${list(holidays)}` : ''}
<p style="margin:24px 0 0 0;">${photoId}</p>
<p style="margin:8px 0 0 0;">Questions? Call us at <a href="tel:${STORE_PHONE_TEL}" style="color:${COLORS.brown};">${STORE_PHONE_DISPLAY}</a>.</p>
${ownMailbox ? '' : `<p style="margin:8px 0 0 0;">${noReply}</p>`}
</div>
</body>
</html>`;

	return { subject: SUBJECT, html, text };
}
