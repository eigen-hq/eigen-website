/**
 * Buchungsseite /buchen: Hierher führt „Server hinzufügen“ in der Console einer Plattform, die wir
 * betreiben. Drei Schritte ohne Skript und ohne Cookie: Größe ansehen und Mail-Adresse nennen, Link
 * im Postfach öffnen (nur Adressen, die für die Plattform bestellen dürfen, bekommen einen), bestellen.
 * Auf demselben Weg entsteht das Budget, bis zu dem die Plattform selbst bucht (kind = budget).
 * Der Link gilt für diese eine Buchung. Ein GET bestellt nie: Virenscanner öffnen Links in Mails.
 */
import { machineSizes, maxMachines, type MachineSize } from '../../website/src/data/machines';
import { euro } from '../../website/src/data/tiers';
import { addMachine, describe, hash, monthly, paidAndTold, sizeOf } from './cells';
import { config, databaseReady, mailReady } from './config';
import { database } from './db';
import { limited, minutes, validEmail } from './http';
import { sendMail } from './mail';
import { bookingLink, budgetLink } from './mails';
import { escape, page } from './page';
import { payment } from './payments';

const linkMinutes = 60;

const sizeRow = (m: MachineSize, checked: boolean) => `
<label class="size"><input type="radio" name="size" value="${m.size}"${checked ? ' checked' : ''}><b>${m.memory} GB Arbeitsspeicher</b><b>${euro(m.price)}</b><span>${m.cpu} Kerne, ${m.disk} GB Speicher</span><span>im Monat</span></label>`;

const back = (url: string | null) => (url ? `<a class="go" href="${escape(url)}">Zurück zur Console</a>` : '');
const redirect = (to: string) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

const expired = () => page('Link abgelaufen', 'Einfach neu anfangen.', 'Eine Buchung gilt einen Tag, der Link aus der Mail eine Stunde. In der Console unter „Server“ auf „Server hinzufügen“ geht es von vorn los. Bestellt wurde nichts.', 410);

export async function booking(req: Request, url: URL, ip: string): Promise<Response> {
	try {
		if (!databaseReady() || !mailReady()) return page('Gerade nicht erreichbar', 'Bitte später noch einmal.', 'Buchen geht im Moment nicht. Die Plattform läuft davon unberührt weiter.', 503);
		if (req.method === 'GET' || req.method === 'HEAD') {
			if (url.pathname === '/buchen') return await show(url);
			if (url.pathname === '/buchen/testzahlung' && config.payment === 'test') return testPayment(url);
			return redirect('/');
		}
		if (req.method !== 'POST') return new Response('Methode nicht erlaubt', { status: 405, headers: { Allow: 'GET, HEAD, POST' } });
		if (limited(`booking:${ip}`, 30, minutes(10))) return page('Einen Moment', 'Das ging sehr schnell.', 'Bitte in ein paar Minuten noch einmal versuchen.', 429);
		const text = await req.text();
		const form = new URLSearchParams(text.length > 5_000 ? '' : text);
		if (url.pathname === '/buchen') return await askForLink(form);
		if (url.pathname === '/buchen/bestellen') return await order(form);
		if (url.pathname === '/buchen/testzahlung' && config.payment === 'test') return await testPaid(form);
		return redirect('/');
	} catch (error) {
		console.error('booking', error);
		return page('Das hat nicht geklappt', 'Der Fehler liegt bei uns.', 'Bitte in ein paar Minuten noch einmal versuchen. Doppelt bestellt wird dabei nichts.', 500);
	}
}

const isId = (v: string | null): v is string => !!v && /^[0-9a-f-]{36}$/.test(v);

async function find(id: string | null) {
	if (!isId(id)) return null;
	const sql = await database();
	const [row] = await sql`
		SELECT b.*, b.expires_at < now() AS over, c.company, c.contacts, c.budget, m.id AS machine, m.number, m.state, m.size AS bought, m.price
		FROM bookings b JOIN cells c ON c.name = b.cell AND c.ended_at IS NULL LEFT JOIN machines m ON m.booking = b.id WHERE b.id = ${id}`.catch(() => []);
	return row ?? null;
}

async function findLink(id: string | null, token: string | null) {
	if (!isId(id) || !token) return null;
	const sql = await database();
	const [row] = await sql`SELECT * FROM booking_links WHERE token_hash = ${hash(token)} AND booking = ${id} AND expires_at > now()`;
	return row ?? null;
}

async function show(url: URL) {
	const b = await find(url.searchParams.get('b'));
	if (!b) return expired();
	const token = url.searchParams.get('t');
	const link = await findLink(b.id, token);
	if (b.machine && b.state !== 'unpaid') return ordered(b);
	if (b.set_at) return budgetSet(b);
	if (b.over) return expired();
	if (link) return link.budget ? confirmBudget(b, link, token!) : confirm(b, link, token!);
	return choose(b, token ? 'Der Link aus der Mail ist abgelaufen. Ein neuer ist schnell verschickt.' : '');
}

/** Schritt 1: was passt und was es kostet. Empfohlen ist, was die Plattform braucht; größer liegt einen Klick tiefer. */
async function choose(b: Record<string, any>, note = '', status = 200, email = '') {
	if (b.kind === 'budget') return chooseBudget(b, note, status, email);
	const fits = sizeOf(b.size);
	const others = machineSizes.filter((m) => m.price > fits.price);
	return page('Mehr Platz für die Plattform', 'Dieser Server passt.', note, status, `
<form method="post" action="/buchen"><input type="hidden" name="b" value="${b.id}">
<fieldset aria-label="Größe">${sizeRow(fits, true)}${others.length ? `<details><summary>Lieber größer?</summary>${others.map((m) => sizeRow(m, false)).join('')}</details>` : ''}</fieldset>
${mailField(email, status === 400)}
<p class="fine">Noch keine Bestellung: Der Link führt zur Übersicht mit allen Kosten, erst dort wird bestellt.</p></form>`);
}

const mailField = (email: string, wrong = false) => `<p class="text"><label for="email">Mail-Adresse, die für die Plattform bestellen darf</label></p>
<input class="field" id="email" name="email" type="email" autocomplete="email" placeholder="name@company.com" required value="${escape(email)}"${wrong ? ' aria-invalid="true" aria-describedby="wrong" autofocus' : ''}>
${wrong ? '<p class="wrong" id="wrong">An der Mail-Adresse stimmt etwas nicht, bitte noch einmal ansehen.</p>' : ''}<button>Link schicken</button>`;

/** Das Budget: so gewählt, wie man es sich vorstellt, als Platz für einen weiteren Server. */
async function chooseBudget(b: Record<string, any>, note = '', status = 200, email = '') {
	const now = await monthly(await database(), b.cell);
	const rows = machineSizes.map((m, i) => `
<label class="size"><input type="radio" name="size" value="${m.size}"${i === 0 ? ' checked' : ''}><b>bis ${euro(now + m.price)}</b><b>im Monat</b><span>reicht für einen Server mit ${m.memory} GB${now ? ' mehr' : ''}</span></label>`);
	return page('Die Plattform bucht selbst', 'Bis zu diesem Betrag, ohne zu fragen.', note || `Wird es eng, bucht die Plattform einen Server dazu und sagt Bescheid. Mehr als das Budget kosten die zusätzlichen Server zusammen nie.${now ? ` Im Moment sind es ${euro(now)} im Monat.` : ''}`, status, `
<form method="post" action="/buchen"><input type="hidden" name="b" value="${b.id}">
<fieldset aria-label="Budget">${rows.join('')}</fieldset>
${mailField(email, status === 400)}
<p class="fine">Noch nichts festgelegt: Das passiert erst hinter dem Link in der Mail. Kosten entstehen erst, wenn wirklich ein Server dazukommt.</p></form>`);
}

async function askForLink(form: URLSearchParams) {
	const b = await find(form.get('b'));
	if (!b) return expired();
	if (b.machine && b.state !== 'unpaid') return ordered(b);
	if (b.set_at) return budgetSet(b);
	if (b.over) return expired();
	const email = (form.get('email') ?? '').trim().toLowerCase();
	const size = machineSizes.find((m) => m.size === form.get('size')) ?? sizeOf(b.size);
	if (!validEmail(email)) return choose(b, '', 400, email);
	// Die Antwort ist immer dieselbe: Sie verrät nicht, wer für die Plattform bestellen darf.
	if (b.contacts.includes(email) && !limited(`booking-mail:${b.id}`, 5, minutes(60))) {
		const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
		const sql = await database();
		const budget = b.kind === 'budget' ? (await monthly(sql, b.cell)) + size.price : null;
		const link = `${config.publicUrl}/buchen?b=${b.id}&t=${token}`;
		await sql`INSERT INTO booking_links (token_hash, booking, email, size, budget, expires_at) VALUES (${hash(token)}, ${b.id}, ${email}, ${size.size}, ${budget}, now() + ${`${linkMinutes} minutes`}::interval)`;
		await sendMail({ to: email, ...(budget ? budgetLink({ link, budget: euro(budget) }) : bookingLink({ link, machine: describe(size), price: euro(size.price) })), headers: { 'Auto-Submitted': 'auto-generated' } });
	}
	return page('Link im Postfach', 'Nur noch ein Klick.', `Wenn ${email} für die Plattform bestellen darf, ist jetzt ein Link dorthin unterwegs. Er gilt eine Stunde.`, 200, `
<p class="fine">Nichts angekommen? Dann im Spam nachsehen oder <a href="/buchen?b=${b.id}">eine andere Adresse nehmen</a>. Bestellen dürfen die Adressen aus dem Vertrag.</p>`);
}

/** Schritt 3: alles auf einen Blick, dann der Knopf. */
function confirm(b: Record<string, any>, link: Record<string, any>, token: string) {
	const m = sizeOf(link.size);
	return page('Alles richtig?', 'Dann kommt der Server von allein.', '', 200, `
<dl class="facts"><div><dt>Für</dt><dd>${escape(b.company)}</dd></div><div><dt>Server</dt><dd>${m.memory} GB Arbeitsspeicher<br>${m.cpu} Kerne, ${m.disk} GB Speicher</dd></div><div><dt>Kosten</dt><dd>${euro(m.price)} im Monat, inkl. MwSt.</dd></div><div><dt>Zahlung</dt><dd>${escape(payment().label)}</dd></div></dl>
<form method="post" action="/buchen/bestellen"><input type="hidden" name="b" value="${b.id}"><input type="hidden" name="t" value="${escape(token)}">
<button>Zahlungspflichtig bestellen</button></form>
<p class="fine">Berechnet wird auf den Tag, ab dem Moment, in dem er zur Plattform gehört. Kündigen geht jederzeit: den Server in der Console unter „Server“ zurückgeben, damit enden die Kosten. Es gelten die <a href="/rechtliches#agb">AGB</a>.</p>`);
}

function confirmBudget(b: Record<string, any>, link: Record<string, any>, token: string) {
	return page('Alles richtig?', 'Dann bucht die Plattform selbst, wenn es eng wird.', '', 200, `
<dl class="facts"><div><dt>Für</dt><dd>${escape(b.company)}</dd></div><div><dt>Budget</dt><dd>bis ${euro(Number(link.budget))} im Monat, inkl. MwSt.</dd></div><div><dt>Gilt für</dt><dd>alle zusätzlichen Server zusammen</dd></div><div><dt>Zahlung</dt><dd>${escape(payment().label)}</dd></div></dl>
<form method="post" action="/buchen/bestellen"><input type="hidden" name="b" value="${b.id}"><input type="hidden" name="t" value="${escape(token)}">
<button>Budget verbindlich festlegen</button></form>
<p class="fine">Berechnet wird nur, was dazukommt, auf den Tag. Zu jedem Server kommt eine Mail. Beenden geht jederzeit in der Console unter „Server“. Es gelten die <a href="/rechtliches#agb">AGB</a>.</p>`);
}

const budgetSet = (b: Record<string, any>) => (b.budget
	? page('Das Budget steht', 'Ab jetzt bucht die Plattform selbst.', `Bis ${euro(Number(b.budget))} im Monat. Wird es eng, kommt ein Server dazu, und eine Mail sagt Bescheid. Zu tun ist nichts mehr.`, 200, back(b.return_url))
	: page('Kein Budget mehr', 'Die Plattform fragt wieder vorher.', 'Ein neues lässt sich jederzeit in der Console unter „Server“ festlegen.', 200, back(b.return_url)));

async function order(form: URLSearchParams) {
	const b = await find(form.get('b'));
	const token = form.get('t');
	const link = b && (await findLink(b.id, token));
	if (b?.machine && b.state !== 'unpaid') return ordered(b);
	if (b?.set_at) return budgetSet(b);
	if (!b || b.over || !link) return expired();
	const m = sizeOf(link.size);
	const sql = await database();
	if (link.budget) {
		await sql.begin(async (tx) => {
			const first = await tx`UPDATE bookings SET set_at = now() WHERE id = ${b.id} AND set_at IS NULL RETURNING id`;
			if (first.length) await tx`UPDATE cells SET budget = ${link.budget}, budget_by = ${link.email} WHERE name = ${b.cell}`;
		});
		return redirect(`/buchen?b=${b.id}`);
	}
	// Eine Buchung wird höchstens ein Server (UNIQUE), auch bei zwei Klicks.
	const made = await sql.begin(async (tx) => {
		await tx`SELECT 1 FROM cells WHERE name = ${b.cell} FOR UPDATE`;
		const [again] = await tx`SELECT id, number, state FROM machines WHERE booking = ${b.id}`;
		if (again) return again;
		return addMachine(tx, b.cell, b.id, m, link.email);
	});
	if (!made) return page('Das besprechen wir kurz', 'So viele Server braucht kaum eine Firma.', `Mehr als ${maxMachines} zusätzliche Server bestellt niemand ohne ein Gespräch. Eine kurze Mail an ${config.contactTo}, und wir finden, was wirklich fehlt. Bestellt wurde nichts.`, 409, back(b.return_url));
	if (made.state !== 'unpaid') return redirect(`/buchen?b=${b.id}`);
	const go = await payment().start({ machine: made.id, company: b.company, email: link.email, price: m.price, back: `/buchen?b=${b.id}&t=${token}` });
	if ('redirect' in go) return redirect(go.redirect);
	await paidAndTold(made.id);
	return redirect(`/buchen?b=${b.id}`);
}

/** Bestellt. Wie weit er ist, zeigt die Console; hier steht es in einem Satz. */
function ordered(b: Record<string, any>) {
	const m = sizeOf(b.bought);
	const [title, hint, text] =
		b.state === 'joined' ? ['Der Server ist da', 'Apps laufen ab jetzt auch auf ihm.', `${describe(m)}.`]
		: b.state === 'left' || b.state === 'ended' ? ['Der Server ist weg', 'Die Kosten sind beendet.', 'Mehr Platz gibt es jederzeit wieder, in der Console unter „Server“.']
		: b.state === 'failed' ? ['Es dauert länger', 'Wir sehen schon nach.', 'Der Server ist noch nicht gestartet. Bis er zur Plattform gehört, kostet er nichts, und die Plattform läuft weiter wie bisher.']
		: ['Bestellt', 'Der Rest geht von allein.', `${describe(m)}. In etwa zehn Minuten gehört der Server zur Plattform, zu tun ist nichts mehr. Die Console zeigt, wie weit er ist.`];
	return page(title!, hint!, text!, 200, back(b.return_url));
}

// ---------- Testzahlung (PAYMENT=test) ----------

const testBack = (v: string | null) => (v && /^\/buchen\?b=[0-9a-f-]{36}&t=[\w-]+$/.test(v) ? v : '/');

function testPayment(url: URL) {
	const to = testBack(url.searchParams.get('zurueck'));
	return page('Testzahlung', 'Hier fließt kein Geld.', 'Diese Seite steht dort, wo später die des Zahlungsanbieters ist.', 200, `
<form method="post" action="/buchen/testzahlung"><input type="hidden" name="m" value="${escape(url.searchParams.get('m') ?? '')}"><input type="hidden" name="zurueck" value="${escape(to)}">
<button>Als bezahlt melden</button> <a class="go quiet" href="${escape(to)}">Abbrechen</a></form>`);
}

async function testPaid(form: URLSearchParams) {
	const to = testBack(form.get('zurueck'));
	const at = new URL(to, config.publicUrl);
	const link = await findLink(at.searchParams.get('b'), at.searchParams.get('t'));
	const b = link && (await find(link.booking));
	if (!b || b.machine !== form.get('m')) return expired();
	if (b.state === 'unpaid') await paidAndTold(b.machine);
	return redirect(`/buchen?b=${b.id}`);
}
