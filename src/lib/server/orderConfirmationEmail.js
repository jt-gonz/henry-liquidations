/**
 * The email a customer gets right after paying. Kept free of SvelteKit imports
 * so it can be unit tested.
 */
import { getColorName } from '../constants/colors.js';
import { STORE_ADDRESS, STORE_PHONE_DISPLAY } from '../constants/delivery.js';
import {
	COLORS,
	NO_REPLY,
	callUsHtml,
	emailPage,
	heading,
	holidayHourLines,
	list,
	regularHourLines
} from './emailLayout.js';
import { escapeHtml } from './escapeHtml.js';

/** @param {number} cents */
const money = (cents) =>
	(cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

/** @param {unknown} dollars */
const toCents = (dollars) => Math.round(Number(dollars ?? 0) * 100);

/** @param {any} details The order's shipping_address JSON. */
const addressLines = (details) => {
	const a = details?.address;
	if (!a?.line1) return [];
	return [details.name, a.line1, a.line2, `${a.city}, ${a.state} ${a.postal_code}`].filter(Boolean);
};

/**
 * @param {{ order: any, totalCents: number, now?: Date, ownMailbox?: boolean }} params
 *   `order` is the saved orders row and `totalCents` is what Stripe charged.
 * @returns {{ subject: string, html: string, text: string }}
 */
export function renderOrderConfirmationEmail({
	order,
	totalCents,
	now = new Date(),
	ownMailbox = false
}) {
	// Same short number staff see in the admin.
	const number = String(order.id).slice(0, 8).toUpperCase();
	const delivery = order.fulfillment_method === 'ship';
	/** @type {any[]} */
	const items = order.items ?? [];

	const itemRows = items.map((i) => ({
		label: `${i.name}${i.color ? `, ${getColorName(i.color)}` : ''} (quantity: ${i.quantity})`,
		cents: toCents(i.price) * i.quantity
	}));
	const feeCents = delivery ? toCents(order.shipping_fee) : 0;
	const taxCents = toCents(order.shipping_address?.sales_tax);
	const extraRows = [
		...(feeCents ? [{ label: 'Delivery', cents: feeCents }] : []),
		...(taxCents ? [{ label: 'Sales tax', cents: taxCents }] : [])
	];

	// Item prices are read when the payment arrives. If one was edited while the
	// customer was paying, the rows no longer add up to the charge, so show only
	// the total.
	const sum = [...itemRows, ...extraRows].reduce((n, r) => n + r.cents, 0);
	const itemized = sum === totalCents;
	const rows = itemized ? [...itemRows, ...extraRows] : itemRows;
	const total = money(totalCents);

	const intro = 'Thank you for your order!';
	const paid = `We received your payment. Your order number is ${number}.`;
	const address = delivery ? addressLines(order.shipping_address) : [];
	const next = delivery
		? 'Our local team will contact you to schedule a drop-off time.'
		: "We'll email you when your order is ready, usually within 1 to 2 business days. Please wait for that email, or call us before you come. Bring this email and a valid photo ID.";
	const hours = regularHourLines();
	const holidays = holidayHourLines(now);

	const text = [
		intro,
		paid,
		'',
		'Your order:',
		...rows.map((r) => `- ${r.label}${itemized ? `: ${money(r.cents)}` : ''}`),
		`Total paid: ${total}`,
		'',
		'What happens next:',
		next,
		...(address.length ? ['', 'Delivery address:', ...address] : []),
		...(delivery ? [] : ['', 'Pickup address:', STORE_ADDRESS]),
		'',
		'Store hours:',
		...hours,
		...(holidays.length ? ['', 'Holiday hours:', ...holidays] : []),
		'',
		`Questions? Call us at ${STORE_PHONE_DISPLAY}.`,
		...(ownMailbox ? [] : [NO_REPLY])
	].join('\n');

	const cell = 'padding:8px 0;border-bottom:1px solid #e6dccd;vertical-align:top;';
	/** @param {{ label: string, cents: number }} r */
	const row = (r) =>
		`<tr><td style="${cell}">${escapeHtml(r.label)}</td><td style="${cell}padding-left:16px;text-align:right;white-space:nowrap;">${itemized ? money(r.cents) : ''}</td></tr>`;

	const html =
		emailPage(`<p style="font-size:18px;font-weight:700;margin:0;">${escapeHtml(intro)}</p>
<p style="margin:8px 0 0 0;">${escapeHtml(paid)}</p>
${heading('Your order')}
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:15px;color:${COLORS.dark};">
${rows.map(row).join('\n')}
<tr><td style="padding:10px 0;font-weight:700;">Total paid</td><td style="padding:10px 0 10px 16px;text-align:right;font-weight:700;white-space:nowrap;">${total}</td></tr>
</table>
${heading('What happens next')}
<p style="margin:0;">${escapeHtml(next)}</p>
${address.length ? `${heading('Delivery address')}\n<p style="margin:0;">${address.map(escapeHtml).join('<br>')}</p>` : ''}
${delivery ? '' : `${heading('Pickup address')}\n<p style="margin:0;">${escapeHtml(STORE_ADDRESS)}</p>`}
${heading('Store hours')}
${list(hours)}
${holidays.length ? `${heading('Holiday hours')}\n${list(holidays)}` : ''}
<div style="margin-top:24px;">${callUsHtml()}</div>
${ownMailbox ? '' : `<p style="margin:8px 0 0 0;">${NO_REPLY}</p>`}`);

	return { subject: `Order ${number} confirmed: Henry's Liquidation Store`, html, text };
}
