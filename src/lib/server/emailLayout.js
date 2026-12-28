/**
 * Pieces shared by the emails customers get. Kept free of SvelteKit imports so
 * the emails can be unit tested.
 */
import { STORE_HOURS, holidayHoursStatus } from '../constants/hours.js';
import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '../constants/delivery.js';
import { escapeHtml } from './escapeHtml.js';

// Same brand colours as reportEmail.js.
export const COLORS = { dark: '#2b2420', brown: '#bf5730', bg: '#faf6ef' };

export const NO_REPLY = "Replies to this email aren't read, so please call us instead.";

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

export const regularHourLines = () => STORE_HOURS.map((h) => `${h.label}: ${h.display}`);

/** Upcoming holiday hours, empty outside the season. @param {Date} now */
export const holidayHourLines = (now) =>
	holidayHoursStatus(now).season.map((e) => `${e.label}, ${formatDate(e.date)}: ${holidayText(e)}`);

/** @param {string} title */
export const heading = (title) =>
	`<h2 style="font-size:15px;margin:24px 0 8px 0;color:${COLORS.brown};">${title}</h2>`;

/** @param {string[]} lines Plain text, escaped here. */
export const list = (lines) =>
	`<ul style="margin:0;padding-left:20px;">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`;

export const callUsHtml = () =>
	`<p style="margin:8px 0 0 0;">Questions? Call us at <a href="tel:${STORE_PHONE_TEL}" style="color:${COLORS.brown};">${STORE_PHONE_DISPLAY}</a>.</p>`;

/** @param {string} body HTML */
export const emailPage = (body) => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 16px;background:${COLORS.bg};color:${COLORS.dark};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;">
<div style="max-width:600px;margin:0 auto;">
${body}
</div>
</body>
</html>`;
