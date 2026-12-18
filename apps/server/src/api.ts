/**
 * API der Website unter /api (nur bei SITE=website):
 *
 *   POST /api/waitlist              { email, plan }  → 200 { ok: true }; schickt den Bestätigungslink,
 *                                   auch an schon bestätigte Adressen (mit Hinweis; ein neuer Plan
 *                                   gilt erst nach dem Link), höchstens alle 10 Minuten;
 *                                   unbestätigt zählen die sieben Tage ab der Mail
 *   GET  /api/waitlist/confirm?t=   bestätigt den Eintrag bzw. den neuen Plan (Link aus der Mail) → 303 auf
 *                                   /warteliste?bestaetigt=<token> bzw. ?abgelaufen
 *   GET  /api/waitlist/leave?t=     → 303 auf /warteliste?austragen=…: die Seite trägt per POST aus
 *   POST /api/waitlist/leave?t=     löscht den Eintrag (Abmeldung, jederzeit); mit Accept JSON
 *                                   → { ok: true }, sonst → 303 auf /warteliste?ausgetragen
 *   POST /api/contact               { email, message, topic? } → 200 { ok: true }; Mail ans Team
 *   GET  /api/health                was eingeschaltet ist
 *   GET  /api/waitlist/count        mit Authorization: Bearer <WAITLIST_COUNT_ACCESS>
 *                                   → { confirmed, pending }; nur Zahlen, keine Adressen.
 *                                   404, solange WAITLIST_COUNT_ACCESS nicht gesetzt ist
 *
 * 503, solange Datenbank oder Mail fehlen: Die Seite fällt dann zurück (Kontakt öffnet das
 * Mailprogramm, die Warteliste sagt, dass sie gerade nicht erreichbar ist). Keine Antwort verrät,
 * ob eine Adresse schon eingetragen ist.
 */
import { config, databaseReady, mailReady } from './config';
import { database } from './db';
import { sendMail } from './mail';
import { waitlistConfirm } from './mails';
// Beim Bauen eingebettet (bun build), im Image liegt nur server.js.
import logoSvg from '../../../packages/brand/logo-mark.svg' with { type: 'text' };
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
	// Neu eingetragen (kein Konflikt, xmax = 0): Ereignis „joined“ in den Verlauf, ohne Adresse.
	const [row] = await sql`
		WITH up AS (
			INSERT INTO waitlist (email, plan, token) VALUES (${email}, ${plan}, ${token})
			ON CONFLICT (email) DO UPDATE SET
				plan = CASE WHEN waitlist.mailed_at > now() - interval '10 minutes' OR waitlist.confirmed_at IS NOT NULL
					THEN waitlist.plan ELSE EXCLUDED.plan END,
				new_plan = CASE
					WHEN waitlist.mailed_at > now() - interval '10 minutes' THEN waitlist.new_plan
					WHEN waitlist.confirmed_at IS NOT NULL AND EXCLUDED.plan <> waitlist.plan THEN EXCLUDED.plan
				END
			RETURNING token, confirmed_at, mailed_at, plan, new_plan, (xmax = 0) AS inserted
		), ev AS (
			INSERT INTO waitlist_events (kind, plan) SELECT 'joined', plan FROM up WHERE inserted
		)
		SELECT * FROM up
	`;
	// Plan: Unbestätigt gilt der neue gleich (bestätigt wird ohnehin noch), bestätigt wartet er in
	// new_plan auf den Link. Innerhalb der 10 Minuten nach einer Mail ändert sich nichts, damit der
	// Link genau das bestätigt, was in der Mail steht.
	// Eben erst angeschrieben: nicht gleich noch eine Mail.
	if (row.mailed_at && Date.now() - new Date(row.mailed_at).getTime() < minutes(10)) return json(200, { ok: true });
	// Schon bestätigt: dieselbe Mail wie beim ersten Mal, mit kleinem Hinweis. Die Seite antwortet
	// in jedem Fall gleich (verrät nicht, wer eingetragen ist), die Antwort steht nur im Postfach.
	// Ein anderer Plan wartet in new_plan, bis der Link der Mail ihn bestätigt; bis dahin bleibt
	// der bisherige, die Adresse bleibt auf der Liste.
	const again = !row.confirmed_at ? undefined : row.new_plan ? ('plan' as const) : ('same' as const);

	const confirm = `${config.publicUrl}/api/waitlist/confirm?t=${row.token}`;
	const leave = `${config.publicUrl}/api/waitlist/leave?t=${row.token}`;
	try {
		await sendMail({
			to: email,
			...waitlistConfirm({ email, plan: row.new_plan ?? row.plan, confirm, leave, again }),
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
	// Unbestätigt: Die sieben Tage bis zum Löschen (pruneUnconfirmed) zählen ab dieser Mail, wie sie
	// es sagt. Bestätigt: Eintrag und Bestätigung bleiben (Nachweis der Einwilligung).
	await sql`
		UPDATE waitlist SET mailed_at = now(),
			created_at = CASE WHEN confirmed_at IS NULL THEN now() ELSE created_at END
		WHERE email = ${email}
	`;
	return json(200, { ok: true });
}

/** Kleine Seite, solange die Datenbank fehlt (sonst führen die Links auf /warteliste), im Stil der Mail: graue
 *  Fläche, weiße Karte mit Logo, Titel und grauer Unterzeile (mails.ts, Figma „Warteliste / Mail“). */
function page(title: string, hint: string, text: string, status = 200, action = '') {
	const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
	return new Response(
		`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escape(title)} | Eigen</title><link rel="icon" href="/favicon.svg?v=2">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f2f2f2;color:#000;
font:16px/1.5 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:600px;background:#fff;border-radius:24px;padding:48px;animation:in .5s cubic-bezier(.2,.7,.2,1) both}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
.logo{display:flex;align-items:center;gap:12px;font-size:20px;font-weight:600;color:#000;text-decoration:none}
.logo svg{width:24px;height:24px}
h1{margin:32px 0 0;font-size:28px;font-weight:400;line-height:1.5}
.hint{margin:8px 0 0;color:#808080}
.text{margin:32px 0 0}
form{margin:32px 0 0}
button{font:inherit;font-weight:500;padding:12px 24px;border:0;border-radius:999px;background:#000;color:#fff;cursor:pointer;transition:opacity .2s}
button:hover{opacity:.85}
.back{display:inline-block;margin-top:32px;font-size:13px;color:#808080}
.back a{color:#000;font-weight:500}
@media (max-width:620px){body{padding:0;place-items:stretch}main{border-radius:0;padding:32px 24px}}
@media (prefers-reduced-motion:reduce){main{animation:none}button{transition:none}}
</style></head>
<body><main><a class="logo" href="/" aria-label="Eigen – Startseite">${logoSvg}<span>Eigen</span></a>
<h1>${escape(title)}</h1><p class="hint">${escape(hint)}</p><p class="text">${escape(text)}</p>${action}
<p class="back"><a href="/">Zur Startseite</a></p></main></body></html>`,
		{ status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
	);
}

const tokenOf = (url: URL) => {
	const t = url.searchParams.get('t') ?? '';
	return /^[0-9a-f-]{36}$/.test(t) ? t : '';
};

const redirect = (to: string) =>
	new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } });

async function confirmWaitlist(url: URL) {
	if (!databaseReady()) return page('Gerade nicht erreichbar', 'Bitte später noch einmal.', 'Der Link funktioniert, die Warteliste antwortet nur gerade nicht. Bitte den Link später noch einmal öffnen.', 503);
	const token = tokenOf(url);
	const sql = await database();
	// Ein Befehl: bestätigen und, nur beim ersten Mal (prev sieht den Stand davor), das Ereignis
	// „confirmed“ in den Verlauf schreiben. Ein späterer Klick auf denselben Link zählt nicht.
	const rows = token
		? await sql`
				WITH prev AS (
					SELECT token, confirmed_at IS NULL AS first FROM waitlist WHERE token = ${token} FOR UPDATE
				), done AS (
					UPDATE waitlist w SET confirmed_at = coalesce(w.confirmed_at, now()),
						plan = coalesce(w.new_plan, w.plan), new_plan = NULL
					FROM prev WHERE w.token = prev.token
					RETURNING w.email, w.plan, prev.first
				), ev AS (
					INSERT INTO waitlist_events (kind, plan) SELECT 'confirmed', plan FROM done WHERE first
				)
				SELECT email FROM done
			`
		: [];
	// Mit Schlüssel: Die Seite „Eingetragen“ bietet damit gleich das Austragen an.
	return redirect(rows.length ? `/warteliste?bestaetigt=${token}` : '/warteliste?abgelaufen');
}

/** Abmelden leitet auf die Seite der Warteliste, die gleich per POST austrägt: Virenscanner in
 *  Postfächern öffnen Links in Mails von selbst (ohne Skript), ein GET allein darf nichts löschen. */
function askLeave(url: URL) {
	const token = tokenOf(url);
	return redirect(token ? `/warteliste?austragen=${token}` : '/warteliste');
}

/** Gelöscht wird per POST: von der Seite der Warteliste (JSON) oder direkt aus dem Mailprogramm
 *  (List-Unsubscribe-Post, RFC 8058), das der Weiterleitung nicht folgt. */
async function leaveWaitlist(req: Request, url: URL) {
	const wantsJson = (req.headers.get('Accept') ?? '').includes('application/json');
	if (!databaseReady()) return wantsJson ? json(503, { error: 'unavailable' }) : page('Gerade nicht erreichbar', 'Bitte später noch einmal.', 'Der Link funktioniert, die Warteliste antwortet nur gerade nicht. Bitte den Link später noch einmal öffnen.', 503);
	const token = tokenOf(url);
	if (!token) return wantsJson ? json(400, { error: 'token' }) : redirect('/warteliste');
	const sql = await database();
	await sql`
		WITH gone AS (DELETE FROM waitlist WHERE token = ${token} RETURNING plan, confirmed_at IS NOT NULL AS confirmed)
		INSERT INTO waitlist_events (kind, plan, confirmed) SELECT 'left', plan, confirmed FROM gone
	`;
	return wantsJson ? json(200, { ok: true }) : redirect('/warteliste?ausgetragen');
}

/** Anzahl der Einträge, für eine Anzeige im Büro. Nur mit Schlüssel; ohne gesetzten Schlüssel
 *  gibt es die Route nicht. */
async function countWaitlist(req: Request) {
	const secret = config.waitlistCountToken;
	if (!secret) return json(404, { error: 'not found' });
	const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
	const a = new TextEncoder().encode(given);
	const b = new TextEncoder().encode(secret);
	let diff = a.length ^ b.length;
	for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
	if (diff !== 0) return json(401, { error: 'unauthorized' });
	if (!databaseReady()) return json(503, { error: 'unavailable' });
	const sql = await database();
	const [row] = await sql`
		SELECT count(*) FILTER (WHERE confirmed_at IS NOT NULL)::int AS confirmed,
		       count(*) FILTER (WHERE confirmed_at IS NULL)::int AS pending
		FROM waitlist`;
	return json(200, { confirmed: row.confirmed, pending: row.pending });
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
		else if (route === 'POST /api/waitlist/leave') res = await leaveWaitlist(req, url);
		else if (route === 'POST /api/contact') res = await contact(req, ip);
		else if (route === 'GET /api/waitlist/count') res = await countWaitlist(req);
		else if (route === 'GET /api/health') res = json(200, { waitlist: databaseReady() && mailReady(), contact: mailReady() });
		else res = json(404, { error: 'not found' });
	} catch (error) {
		console.error(error);
		res = json(500, { error: 'server' });
	}
	for (const [key, value] of Object.entries(headers)) res.headers.set(key, value);
	return res;
}
