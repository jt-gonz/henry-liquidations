// Run with: npm test. Mocks only: nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { deliverEmail, emailSettings } from '../src/lib/server/mailer.js';
import { renderPickupReadyEmail } from '../src/lib/server/pickupReadyEmail.js';

const gmail = { GMAIL_USER: ' store@example.com ', GMAIL_APP_PASSWORD: ' abcd efgh ijkl mnop ' };
const resend = { RESEND_API_KEY: 'key', RESEND_FROM_EMAIL: 'orders@example.com' };
const gmailSettings = {
	provider: 'gmail',
	user: 'store@example.com',
	pass: 'abcdefghijklmnop',
	from: `"Henry's Liquidation Store" <store@example.com>`
};

test('Gmail settings are trimmed and the app password loses its spaces', () => {
	assert.deepEqual(emailSettings(gmail), gmailSettings);
});

test('Resend is used when Gmail is not set, and Gmail wins when both are', () => {
	assert.deepEqual(emailSettings(resend), { provider: 'resend', from: 'orders@example.com' });
	assert.deepEqual(emailSettings({ ...resend, ...gmail }), gmailSettings);
});

test('blank or missing values mean email is not set up', () => {
	for (const env of [
		{},
		{ GMAIL_USER: 'store@example.com' },
		{ GMAIL_APP_PASSWORD: 'abcd' },
		{ GMAIL_USER: '  ', GMAIL_APP_PASSWORD: 'abcd' },
		{ GMAIL_USER: 'store@example.com', GMAIL_APP_PASSWORD: '   ' },
		{ RESEND_API_KEY: 'key' },
		{ RESEND_FROM_EMAIL: 'orders@example.com' }
	]) {
		assert.equal(emailSettings(env), null);
	}
});

test('Gmail sends over TLS with short timeouts', async (t) => {
	/** @type {any} */
	let options;
	/** @type {any} */
	let message;
	t.mock.method(nodemailer, 'createTransport', (/** @type {any} */ o) => {
		options = o;
		return { sendMail: async (/** @type {any} */ m) => (message = m) };
	});
	const email = { to: 'buyer@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };
	const settings = emailSettings(gmail);
	assert.ok(settings);
	await deliverEmail(settings, email);
	assert.equal(options.host, 'smtp.gmail.com');
	assert.equal(options.port, 465);
	assert.equal(options.secure, true);
	for (const key of ['connectionTimeout', 'greetingTimeout', 'socketTimeout']) {
		assert.equal(options[key], 10_000);
	}
	assert.deepEqual(message, { from: gmailSettings.from, ...email });
});

test('mail from a read inbox does not say replies go unread, in html or text', () => {
	const items = [{ name: 'Sofa', quantity: 1 }];
	const own = renderPickupReadyEmail({ items, ownMailbox: true });
	const other = renderPickupReadyEmail({ items });
	for (const part of /** @type {const} */ (['html', 'text'])) {
		assert.doesNotMatch(own[part], /aren't read/);
		assert.match(other[part], /aren't read/);
	}
});
