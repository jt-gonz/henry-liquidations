/**
 * Outgoing email: a Gmail account (app password) or Resend. Kept free of
 * SvelteKit imports so it can be unit tested.
 */
import nodemailer from 'nodemailer';

/** @typedef {{ provider: 'gmail', user: string, pass: string, from: string } | { provider: 'resend', from: string }} EmailSettings */

const SENDER_NAME = "Henry's Liquidation Store";

// Short, so a stuck SMTP connection can't hang a serverless request.
const TIMEOUT_MS = 10_000;

/**
 * Which sender is configured. Gmail wins if both are.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {EmailSettings | null}
 */
export function emailSettings(env) {
	const user = env.GMAIL_USER?.trim();
	// Google shows app passwords in groups separated by spaces.
	const pass = env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
	if (user && pass) {
		return { provider: 'gmail', user, pass, from: `"${SENDER_NAME}" <${user}>` };
	}
	if (env.RESEND_API_KEY && env.RESEND_FROM_EMAIL) {
		return { provider: 'resend', from: env.RESEND_FROM_EMAIL };
	}
	return null;
}

/**
 * @param {EmailSettings} settings
 * @param {{ to: string, subject: string, html: string, text?: string }} email
 */
export async function deliverEmail(settings, { to, subject, html, text }) {
	const message = { from: settings.from, to, subject, html, text };

	if (settings.provider === 'resend') {
		// Imported here because resend.js reads $env, which only exists inside SvelteKit.
		const { sendEmail } = await import('./resend.js');
		await sendEmail(message);
		return;
	}

	const transport = nodemailer.createTransport({
		host: 'smtp.gmail.com',
		port: 465,
		secure: true,
		auth: { user: settings.user, pass: settings.pass },
		connectionTimeout: TIMEOUT_MS,
		greetingTimeout: TIMEOUT_MS,
		socketTimeout: TIMEOUT_MS
	});
	await transport.sendMail(message);
}
