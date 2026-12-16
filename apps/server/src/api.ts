/**
 * API der Website unter /api (nur bei SITE=website):
 *
 *   POST /api/waitlist              { email, plan }  → 200 { ok: true }; schickt den Bestätigungslink
 *   GET  /api/waitlist/confirm?t=   bestätigt den Eintrag (Link aus der Mail)
 *   GET  /api/waitlist/leave?t=     fragt nach, POST löscht den Eintrag (Abmeldung, jederzeit)
 *   POST /api/contact               { email, message, topic? } → 200 { ok: true }; Mail ans Team
 *   GET  /api/health                was eingeschaltet ist
 *
 * 503, solange Datenbank oder Mail fehlen: Die Seite fällt dann zurück (Kontakt öffnet das
 * Mailprogramm, die Warteliste sagt, dass sie gerade nicht erreichbar ist). Keine Antwort verrät,
 * ob eine Adresse schon eingetragen ist.
 */
import { config, databaseReady, mailReady } from './config';
import { database } from './db';
import { sendMail } from './mail';
import { contactTopics } from '../../website/src/data/contact';

const json = (status: number, body: unknown, headers?: Record<string, string>) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
	});

const emailPattern = /^[^\s@<>()",;:\\]{1,64}@[^\s@<>()",;:\\]+\.[a-z]{2,}$/i;
const validEmail = (value: unknown): value is string =>
	typeof value === 'string' && value.length <= 254 && emailPattern.test(value);

// ---------- Begrenzung je Absender ----------

const hits = new Map<string, number[]>();

/** true, wenn `key` in `windowMs` schon `max` Mal kam. Im Speicher: reicht für einen Server. */
function limited(key: string, max: number, windowMs: number) {
	const now = Date.now();
	const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
	if (recent.length >= max) {
		hits.set(key, recent);
		return true;
	}
	recent.push(now);
	hits.set(key, recent);
	return false;
}

// IP- und Mail-Adressen höchstens 24 Stunden im Speicher (steht so im Datenschutz): Zeiten
// älter als ein Tag fallen alle zehn Minuten heraus, leere Einträge ganz.
setInterval(() => {
	const now = Date.now();
	for (const [key, times] of hits) {
		const recent = times.filter((t) => now - t < 24 * 3600_000);
		if (recent.length) hits.set(key, recent);
		else hits.delete(key);
	}
}, 10 * 60_000).unref();

async function body(req: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
	if (!(req.headers.get('Content-Type') ?? '').includes('application/json')) return null;
	const text = await req.text();
	if (text.length > maxBytes) return null;
	try {
		const value = JSON.parse(text);
		return value && typeof value === 'object' ? value : null;
	} catch {
		return null;
	}
}

// ---------- Warteliste ----------

const minutes = (n: number) => n * 60_000;

async function joinWaitlist(req: Request, ip: string) {
	if (!databaseReady() || !mailReady()) return json(503, { error: 'unavailable' });
	const data = await body(req, 2_000);
	const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
	const plan = typeof data?.plan === 'string' && /^[a-z]{2,20}$/.test(data.plan) ? data.plan : 'kostenlos';
	if (!validEmail(email)) return json(400, { error: 'email' });
	if (limited(`waitlist:${ip}`, 5, minutes(10)) || limited(`waitlist-mail:${email}`, 3, minutes(24 * 60)))
		return json(429, { error: 'rate' });
	// Obergrenze für alle zusammen: Die Mails gehen über den Mailserver der Zelle und tragen
	// dessen Ruf. Lieber eine Stunde Pause als eine Sperrliste.
	if (limited('waitlist-mail:all', 100, minutes(60))) return json(429, { error: 'rate' });

	const sql = await database();
	const token = crypto.randomUUID();
	const [row] = await sql`
		INSERT INTO waitlist (email, plan, token) VALUES (${email}, ${plan}, ${token})
		ON CONFLICT (email) DO UPDATE SET plan = EXCLUDED.plan
		RETURNING token, confirmed_at, mailed_at
	`;
	// Schon bestätigt: nichts verschicken, Antwort wie sonst (verrät nicht, wer eingetragen ist).
	if (row.confirmed_at) return json(200, { ok: true });
	// Unbestätigt und eben erst angeschrieben: nicht gleich noch eine Mail.
	if (row.mailed_at && Date.now() - new Date(row.mailed_at).getTime() < minutes(10)) return json(200, { ok: true });

	const confirm = `${config.publicUrl}/api/waitlist/confirm?t=${row.token}`;
	const leave = `${config.publicUrl}/api/waitlist/leave?t=${row.token}`;
	try {
		await sendMail({
			to: email,
			subject: 'Warteliste von Eigen: Adresse bestätigen',
			text: [
				'Hallo,',
				'',
				`die Adresse ${email} wurde für die Warteliste von Eigen eingetragen. Zum Bestätigen diesen Link öffnen:`,
				'',
				confirm,
				'',
				'Danach kommt nur noch eine Mail zum Start von Eigen. Ohne Bestätigung wird der Eintrag nach sieben Tagen gelöscht.',
				'Wer sich nicht selbst eingetragen hat, kann diese Mail einfach ignorieren.',
				'',
				'Abmelden, jederzeit:',
				leave,
				'',
				'Eigen',
				config.publicUrl,
			].join('\n'),
			headers: {
				'List-Unsubscribe': `<${leave}>`,
				'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
				'Auto-Submitted': 'auto-generated',
			},
		});
	} catch (error) {
		console.error('waitlist mail failed', error);
		return json(502, { error: 'mail' });
	}
	await sql`UPDATE waitlist SET mailed_at = now() WHERE email = ${email}`;
	return json(200, { ok: true });
}

/** Kleine Seite für die Links aus der Mail (Bestätigen, Abmelden). */
function page(title: string, text: string, status = 200, action = '') {
	const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
	return new Response(
		`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escape(title)} | Eigen</title><link rel="icon" href="/favicon.svg?v=2">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px/1.5 system-ui,sans-serif;background:#f4f4f2;color:#141414}
main{max-width:30rem;padding:2rem}h1{font-size:1.6rem;margin:0 0 .5rem}a{color:inherit}button{font:inherit;padding:.6rem 1.2rem;border:0;border-radius:999px;background:#141414;color:#fff;cursor:pointer}
@media (prefers-color-scheme:dark){body{background:#111;color:#eee}button{background:#eee;color:#111}}</style></head>
<body><main><h1>${escape(title)}</h1><p>${escape(text)}</p>${action}<p><a href="/">Zur Startseite</a></p></main></body></html>`,
		{ status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
	);
}

const tokenOf = (url: URL) => {
	const t = url.searchParams.get('t') ?? '';
	return /^[0-9a-f-]{36}$/.test(t) ? t : '';
};

async function confirmWaitlist(url: URL) {
	if (!databaseReady()) return page('Gerade nicht erreichbar', 'Bitte den Link später noch einmal öffnen.', 503);
	const token = tokenOf(url);
	const sql = await database();
	const rows = token
		? await sql`UPDATE waitlist SET confirmed_at = coalesce(confirmed_at, now()) WHERE token = ${token} RETURNING email`
		: [];
	if (!rows.length)
		return page('Link abgelaufen', 'Der Eintrag ist nicht mehr da. Die Warteliste nimmt die Adresse jederzeit neu auf.', 404);
	return page('Bestätigt', 'Die Adresse steht auf der Warteliste. Zum Start von Eigen kommt eine Mail.');
}

/** Abmelden fragt erst nach: Virenscanner in Postfächern öffnen Links in Mails von selbst, ein
 *  GET allein darf deshalb nichts löschen. Gelöscht wird per POST: über den Knopf hier oder
 *  direkt aus dem Mailprogramm (List-Unsubscribe-Post, RFC 8058). */
function askLeave(url: URL) {
	const token = tokenOf(url);
	if (!token) return page('Link ungültig', 'Der Link ist unvollständig. Bitte den ganzen Link aus der Mail öffnen.', 400);
	return page(
		'Abmelden',
		'Die Adresse wird von der Warteliste gelöscht. Danach kommen keine Mails mehr.',
		200,
		`<form method="post" action="/api/waitlist/leave?t=${token}"><button type="submit">Abmelden</button></form>`,
	);
}

async function leaveWaitlist(url: URL) {
	if (!databaseReady()) return page('Gerade nicht erreichbar', 'Bitte den Link später noch einmal öffnen.', 503);
	const token = tokenOf(url);
	const sql = await database();
	if (token) await sql`DELETE FROM waitlist WHERE token = ${token}`;
	return page('Abgemeldet', 'Die Adresse ist von der Warteliste gelöscht. Es kommen keine Mails mehr.');
}

// ---------- Kontakt ----------

async function contact(req: Request, ip: string) {
	if (!mailReady()) return json(503, { error: 'unavailable' });
	const data = await body(req, 20_000);
	const email = typeof data?.email === 'string' ? data.email.trim() : '';
	const message = typeof data?.message === 'string' ? data.message.trim() : '';
	const topic = contactTopics.find((t) => t.id === data?.topic);
	if (!validEmail(email)) return json(400, { error: 'email' });
	if (!message || message.length > 10_000) return json(400, { error: 'message' });
	if (limited(`contact:${ip}`, 5, minutes(60)) || limited('contact:all', 30, minutes(60))) return json(429, { error: 'rate' });
	try {
		await sendMail({
			to: config.contactTo,
			replyTo: email,
			subject: `Anfrage über die Website${topic ? `: ${topic.label}` : ''}`,
			text: [message, '', '---', `Von: ${email}`, `Thema: ${topic?.label ?? 'nicht gewählt'}`, 'Gesendet über das Kontaktformular auf eigen-platform.com. Antworten gehen direkt an den Absender.'].join('\n'),
		});
	} catch (error) {
		console.error('contact mail failed', error);
		return json(502, { error: 'mail' });
	}
	return json(200, { ok: true });
}

// ---------- Verteilung ----------

function cors(req: Request): Record<string, string> {
	const origin = req.headers.get('Origin');
	if (!origin || !config.origins.includes(origin)) return {};
	return {
		'Access-Control-Allow-Origin': origin,
		'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
		'Access-Control-Allow-Headers': 'Content-Type',
		'Access-Control-Max-Age': '600',
		Vary: 'Origin',
	};
}

export async function api(req: Request, url: URL, ip: string): Promise<Response> {
	const headers = cors(req);
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
	let res: Response;
	try {
		const route = `${req.method} ${url.pathname}`;
		if (route === 'POST /api/waitlist') res = await joinWaitlist(req, ip);
		else if (route === 'GET /api/waitlist/confirm') res = await confirmWaitlist(url);
		else if (route === 'GET /api/waitlist/leave') res = askLeave(url);
		else if (route === 'POST /api/waitlist/leave') res = await leaveWaitlist(url);
		else if (route === 'POST /api/contact') res = await contact(req, ip);
		else if (route === 'GET /api/health') res = json(200, { waitlist: databaseReady() && mailReady(), contact: mailReady() });
		else res = json(404, { error: 'not found' });
	} catch (error) {
		console.error(error);
		res = json(500, { error: 'server' });
	}
	for (const [key, value] of Object.entries(headers)) res.headers.set(key, value);
	return res;
}
