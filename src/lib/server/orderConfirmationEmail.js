/**
 * The email a customer gets right after paying. Kept free of SvelteKit imports
 * so it can be unit tested.
 */
import { getColorName } from '../constants/colors.js';
import { STORE_ADDRESS, STORE_PHONE_DISPLAY } from '../constants/delivery.js';
import {
	NO_REPLY,
	callButton,
	directionsButton,
	emailPage,
	heading,
	holidayHourLines,
	orderTable,
	panel,
	paragraph,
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
		name: String(i.name),
		detail: `${i.color ? `${getColorName(i.color)} · ` : ''}Quantity: ${i.quantity}`,
		cents: toCents(i.price) * i.quantity
	}));
	const feeCents = delivery ? toCents(order.shipping_fee) : 0;
	const taxCents = toCents(order.shipping_address?.sales_tax);
	const extraRows = [
		...(feeCents ? [{ name: 'Delivery', detail: '', cents: feeCents }] : []),
		...(taxCents ? [{ name: 'Sales tax', detail: '', cents: taxCents }] : [])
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
		...rows.map(
			(r) =>
				`- ${r.name}${r.detail ? ` (${r.detail})` : ''}${itemized ? `: ${money(r.cents)}` : ''}`
		),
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

	const details = delivery
		? address.length
			? `${heading('Delivery address')}
${panel(address.map(escapeHtml).join('<br>'))}`
			: ''
		: `${heading('Pickup address')}
${panel(`<strong>${escapeHtml(STORE_ADDRESS)}</strong>`)}`;

	const html = emailPage({
		headline: 'Thank you for your order',
		intro: paid,
		body: `${heading('Your order')}
${orderTable(
	rows.map((r) => ({ ...r, amount: itemized ? money(r.cents) : '' })),
	total
)}
${heading('What happens next')}
${paragraph(escapeHtml(next))}
${details}
${delivery ? callButton() : directionsButton()}`,
		now,
		ownMailbox
	});

	return { subject: `Order ${number} confirmed: Henry's Liquidation Store`, html, text };
}
