/**
 * Pieces shared by the emails customers get. Kept free of SvelteKit imports so
 * the emails can be unit tested.
 */
import { STORE_HOURS, holidayHoursStatus } from '../constants/hours.js';
import {
	STORE_ADDRESS,
	STORE_EMAIL,
	STORE_PHONE_DISPLAY,
	STORE_PHONE_TEL
} from '../constants/delivery.js';
import { escapeHtml } from './escapeHtml.js';

const SITE_URL = 'https://www.henrysliquidationstore.com';

// The website's brand colours (src/routes/layout.css). Mail apps can't read CSS
// variables, so they are repeated here.
const DARK = '#161616';
const RED = '#c8102e';
const LINE = '#dedede';
const PANEL = '#f5f5f4';
const MUTED = '#595959';

// Mail apps that load web fonts (Apple Mail) show the site's Archivo; the rest
// use Arial.
const FONT = "font-family:'Archivo',Arial,Helvetica,sans-serif;";
const WIDE = 'font-stretch:112%;letter-spacing:-0.02em;';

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

const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(STORE_ADDRESS)}`;

/** @param {string} title */
export const heading = (title) =>
	`<h2 style="margin:32px 0 8px 0;font-size:20px;line-height:1.25;font-weight:800;color:${DARK};${WIDE}">${title}</h2>`;

/** @param {string} html */
export const paragraph = (html) => `<p style="margin:8px 0 0 0;">${html}</p>`;

/** Grey rounded box, like the site's panels. @param {string} html */
export const panel = (html) =>
	`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;"><tr><td bgcolor="${PANEL}" style="padding:16px;border-radius:16px;background:${PANEL};">${html}</td></tr></table>`;

/** The site's black button. @param {string} href @param {string} label */
const button = (href, label) =>
	`<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;"><tr><td bgcolor="${DARK}" style="border-radius:8px;background:${DARK};"><a href="${href}" style="display:inline-block;padding:13px 20px;font-size:16px;line-height:1.25;font-weight:700;color:#ffffff;text-decoration:none;">${label}</a></td></tr></table>`;

export const directionsButton = () => button(mapUrl, 'Get directions');
export const callButton = () => button(`tel:${STORE_PHONE_TEL}`, `Call ${STORE_PHONE_DISPLAY}`);

/**
 * Item and charge rows, with an optional total in a red price tag. All text is
 * escaped here.
 * @param {{ name: string, detail?: string, amount?: string }[]} rows
 * @param {string} [total]
 */
export const orderTable = (rows, total) => {
	const cell = `padding:12px 0;border-bottom:1px solid ${LINE};vertical-align:top;`;
	const body = rows.map(
		(r) =>
			`<tr><td style="${cell}"><span style="font-weight:600;">${escapeHtml(r.name)}</span>${r.detail ? `<br><span style="font-size:14px;color:${MUTED};">${escapeHtml(r.detail)}</span>` : ''}</td><td align="right" style="${cell}padding-left:16px;white-space:nowrap;">${r.amount ?? ''}</td></tr>`
	);
	if (total) {
		body.push(
			`<tr><td style="padding:16px 0 0 0;font-size:20px;font-weight:800;${WIDE}">Total paid</td><td align="right" style="padding:16px 0 0 16px;"><span style="display:inline-block;padding:5px 10px;border-radius:4px;background:${RED};color:#ffffff;font-size:20px;line-height:1.25;font-weight:800;white-space:nowrap;">${total}</span></td></tr>`
		);
	}
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${body.join('\n')}</table>`;
};

/**
 * The whole email, dressed like the website: logo, red band with the headline,
 * white body, black footer with the store's details and hours.
 *
 * @param {{ headline: string, intro: string, body: string, now: Date, ownMailbox: boolean }} params
 *   `headline` and `intro` are plain text, `body` is HTML.
 */
export function emailPage({ headline, intro, body, now, ownMailbox }) {
	const footerLink = 'color:#ffffff;text-decoration:underline;';
	/** @param {string} title @param {string[]} lines */
	const footerHours = (title, lines) =>
		`<p style="margin:20px 0 4px 0;font-size:16px;font-weight:700;color:#ffffff;">${title}</p>${lines.map(escapeHtml).join('<br>')}`;
	const holidays = holidayHourLines(now);

	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<style>
@font-face{font-family:'Archivo';src:url('${SITE_URL}/email/archivo.woff2') format('woff2');font-weight:100 900;font-stretch:62% 125%;}
</style>
</head>
<body style="margin:0;padding:0;background:${PANEL};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PANEL}" style="background:${PANEL};"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:600px;background:#ffffff;color:${DARK};${FONT}font-size:16px;line-height:1.5;text-align:left;">
<tr><td style="padding:12px 20px;"><a href="${SITE_URL}" style="font-size:22px;font-weight:900;color:${DARK};text-decoration:none;"><img src="${SITE_URL}/email/logo.png" width="223" height="48" alt="Henry's Liquidation Store" style="display:block;border:0;"></a></td></tr>
<tr><td bgcolor="${RED}" style="padding:28px 20px;background:${RED};color:#ffffff;">
<h1 style="margin:0;font-size:28px;line-height:1.1;font-weight:900;text-transform:uppercase;color:#ffffff;font-stretch:125%;">${escapeHtml(headline)}</h1>
<p style="margin:12px 0 0 0;color:#ffffff;">${escapeHtml(intro)}</p>
</td></tr>
<tr><td style="padding:0 20px 36px 20px;">
${body}
</td></tr>
<tr><td bgcolor="${DARK}" style="padding:28px 20px;background:${DARK};color:${LINE};font-size:14px;line-height:1.6;">
<p style="margin:0 0 4px 0;font-size:20px;font-weight:800;color:#ffffff;${WIDE}">Henry's Liquidation Store</p>
<a href="${mapUrl}" style="${footerLink}">${escapeHtml(STORE_ADDRESS)}</a><br>
Questions? Call us at <a href="tel:${STORE_PHONE_TEL}" style="${footerLink}">${STORE_PHONE_DISPLAY}</a><br>
${ownMailbox ? `<a href="mailto:${STORE_EMAIL}" style="${footerLink}">${STORE_EMAIL}</a>` : NO_REPLY}
${footerHours('Hours', regularHourLines())}
${holidays.length ? footerHours('Holiday hours', holidays) : ''}
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
