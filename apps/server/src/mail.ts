/**
 * Mail über den Mailserver der Zelle (needs.mail): innen auf Port 2525, ohne TLS, AUTH LOGIN.
 * Absender ist immer genau die Adresse der App (MAIL_FROM), sonst lehnt der Server ab; wer
 * geschrieben hat, steht bei Kontaktanfragen in Reply-To.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import { config, mailReady } from './config';

let transport: Transporter | null = null;

function transporter() {
	if (!transport) {
		transport = nodemailer.createTransport({
			host: config.mail.host,
			port: config.mail.port,
			secure: false,
			// Innerhalb der Zelle ohne TLS; bietet der Server STARTTLS an, wird es genutzt.
			requireTLS: false,
			tls: { rejectUnauthorized: false },
			auth: config.mail.user ? { user: config.mail.user, pass: config.mail.password } : undefined,
			connectionTimeout: 10_000,
			socketTimeout: 20_000,
		});
	}
	return transport;
}

export interface Mail {
	to: string;
	subject: string;
	text: string;
	html?: string;
	attachments?: { filename: string; content: string; encoding: string; cid: string }[];
	replyTo?: string;
	headers?: Record<string, string>;
}

export async function sendMail(mail: Mail) {
	if (!mailReady()) throw new Error('mail not configured');
	await transporter().sendMail({
		from: { name: 'Eigen', address: config.mail.from },
		to: mail.to,
		subject: mail.subject,
		text: mail.text,
		html: mail.html,
		attachments: mail.attachments,
		replyTo: mail.replyTo,
		headers: mail.headers,
	});
}

/** Post an uns: Hier muss ein Mensch nachsehen. false, wenn sie nicht rausging: Wer sich merkt, dass er etwas gesagt hat, sagt es dann später noch einmal. */
export async function tellUs(subject: string, text: string): Promise<boolean> {
	if (!mailReady()) {
		console.error(subject, text);
		return false;
	}
	try {
		await sendMail({ to: config.contactTo, subject, text });
		return true;
	} catch (error) {
		console.error('mail to us failed', subject, error);
		return false;
	}
}
