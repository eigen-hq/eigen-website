/**
 * Buchungsseite /buchen: Hierher führt „Server hinzufügen“ in der Console einer Plattform, die wir
 * betreiben. Drei Schritte ohne Skript und ohne Cookie: Größe ansehen und Mail-Adresse nennen, Link
 * im Postfach öffnen (nur Adressen, die für die Plattform bestellen dürfen, bekommen einen), bestellen.
 * Auf demselben Weg entsteht das Budget, bis zu dem die Plattform selbst bucht (kind = budget).
 * Der Link gilt für diese eine Buchung. Ein GET bestellt nie: Virenscanner öffnen Links in Mails.
 */
import { machineSizes, maxMachines, type MachineSize } from '../../website/src/data/machines';
import { addMachine, describe, hash, monthly, paidAndTold, sizeOf } from './cells';
import { config, databaseReady, mailReady } from './config';
import { database } from './db';
import { limited, minutes, validEmail } from './http';
import { at, language, money, say } from './language';
import { sendMail } from './mail';
import { bookingLink, budgetLink } from './mails';
import { escape, page } from './page';
import { payment } from './payments';

const linkMinutes = 60;

const sizeRow = (m: MachineSize, checked: boolean) => `
<label class="size"><input type="radio" name="size" value="${m.size}"${checked ? ' checked' : ''}><b>${say(`${m.memory} GB Arbeitsspeicher`, `${m.memory} GB of memory`)}</b><b>${money(m.price)}</b><span>${say(`${m.cpu} Kerne, ${m.disk} GB Speicher`, `${m.cpu} cores, ${m.disk} GB of storage`)}</span><span>${say('im Monat', 'per month')}</span></label>`;

const back = (url: string | null) => (url ? `<a class="go" href="${escape(url)}">${say('Zurück zur Console', 'Back to the console')}</a>` : '');
const redirect = (to: string) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

const expired = () => page(say('Link abgelaufen', 'Link expired'), say('Einfach neu anfangen.', 'Just start again.'), say('Eine Buchung gilt einen Tag, der Link aus der Mail eine Stunde. In der Console unter „Server“ auf „Server hinzufügen“ geht es von vorn los. Bestellt wurde nichts.', 'A booking is valid for one day, the link in the email for one hour. Start over in the console under “Machines” with “Add a machine”. Nothing was ordered.'), 410);

export async function booking(req: Request, url: URL, ip: string): Promise<Response> {
	try {
		if (!databaseReady() || !mailReady()) return page(say('Gerade nicht erreichbar', 'Unavailable right now'), say('Bitte später noch einmal.', 'Try again later.'), say('Buchen geht im Moment nicht. Die Plattform läuft davon unberührt weiter.', 'Booking isn’t possible at the moment. Your platform keeps running as usual.'), 503);
		if (req.method === 'GET' || req.method === 'HEAD') {
			if (url.pathname === '/buchen') return await show(url);
			if (url.pathname === '/buchen/testzahlung' && config.payment === 'test') return testPayment(url);
			return redirect(at('/'));
		}
		if (req.method !== 'POST') return new Response('Methode nicht erlaubt', { status: 405, headers: { Allow: 'GET, HEAD, POST' } });
		if (limited(`booking:${ip}`, 30, minutes(10))) return page(say('Einen Moment', 'One moment'), say('Das ging sehr schnell.', 'That was a lot at once.'), say('Bitte in ein paar Minuten noch einmal versuchen.', 'Try again in a few minutes.'), 429);
		const text = await req.text();
		const form = new URLSearchParams(text.length > 5_000 ? '' : text);
		if (url.pathname === '/buchen') return await askForLink(form);
		if (url.pathname === '/buchen/bestellen') return await order(form);
		if (url.pathname === '/buchen/testzahlung' && config.payment === 'test') return await testPaid(form);
		return redirect(at('/'));
	} catch (error) {
		console.error('booking', error);
		return page(say('Das hat nicht geklappt', 'That didn’t work'), say('Der Fehler liegt bei uns.', 'The problem is on our side.'), say('Bitte in ein paar Minuten noch einmal versuchen. Doppelt bestellt wird dabei nichts.', 'Try again in a few minutes. Nothing will be ordered twice.'), 500);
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
	return choose(b, token ? say('Der Link aus der Mail ist abgelaufen. Ein neuer ist schnell verschickt.', 'The link in the email has expired. Request a new one here.') : '');
}

/** Schritt 1: was passt und was es kostet. Empfohlen ist, was die Plattform braucht; größer liegt einen Klick tiefer. */
async function choose(b: Record<string, any>, note = '', status = 200, email = '') {
	if (b.kind === 'budget') return chooseBudget(b, note, status, email);
	const fits = sizeOf(b.size);
	const others = machineSizes.filter((m) => m.price > fits.price);
	return page(say('Mehr Platz für die Plattform', 'More room for your platform'), say('Dieser Server passt.', 'This server fits.'), note, status, `
<form method="post" action="/buchen"><input type="hidden" name="b" value="${b.id}">
<fieldset aria-label="${say('Größe', 'Size')}">${sizeRow(fits, true)}${others.length ? `<details><summary>${say('Lieber größer?', 'Need a bigger one?')}</summary>${others.map((m) => sizeRow(m, false)).join('')}</details>` : ''}</fieldset>
${mailField(email, status === 400)}
<p class="fine">${say('Noch keine Bestellung: Der Link führt zur Übersicht mit allen Kosten, erst dort wird bestellt.', 'Not an order yet: the link takes you to an overview with all costs, and you order there.')}</p></form>`);
}

const mailField = (email: string, wrong = false) => `<p class="text"><label for="email">${say('Mail-Adresse, die für die Plattform bestellen darf', 'Email address that may order for the platform')}</label></p>
<input class="field" id="email" name="email" type="email" autocomplete="email" placeholder="name@company.com" required value="${escape(email)}"${wrong ? ' aria-invalid="true" aria-describedby="wrong" autofocus' : ''}>
${wrong ? `<p class="wrong" id="wrong">${say('An der Mail-Adresse stimmt etwas nicht, bitte noch einmal ansehen.', 'Something is wrong with the email address, please check it.')}</p>` : ''}<button>${say('Link schicken', 'Send link')}</button>`;

/** Das Budget: so gewählt, wie man es sich vorstellt, als Platz für einen weiteren Server. */
async function chooseBudget(b: Record<string, any>, note = '', status = 200, email = '') {
	const now = await monthly(await database(), b.cell);
	const rows = machineSizes.map((m, i) => `
<label class="size"><input type="radio" name="size" value="${m.size}"${i === 0 ? ' checked' : ''}><b>${say('bis', 'up to')} ${money(now + m.price)}</b><b>${say('im Monat', 'per month')}</b><span>${say(`reicht für einen Server mit ${m.memory} GB${now ? ' mehr' : ''}`, `enough for one ${now ? 'more ' : ''}server with ${m.memory} GB`)}</span></label>`);
	return page(say('Die Plattform bucht selbst', 'The platform books by itself'), say('Bis zu diesem Betrag, ohne zu fragen.', 'Up to this amount, without asking.'), note || say(`Wird es eng, bucht die Plattform einen Server dazu und sagt Bescheid. Mehr als das Budget kosten die zusätzlichen Server zusammen nie.${now ? ` Im Moment sind es ${money(now)} im Monat.` : ''}`, `When space runs low, the platform books a server and lets you know. Together, the additional servers never cost more than the budget.${now ? ` Right now it is ${money(now)} per month.` : ''}`), status, `
<form method="post" action="/buchen"><input type="hidden" name="b" value="${b.id}">
<fieldset aria-label="Budget">${rows.join('')}</fieldset>
${mailField(email, status === 400)}
<p class="fine">${say('Noch nichts festgelegt: Das passiert erst hinter dem Link in der Mail. Kosten entstehen erst, wenn wirklich ein Server dazukommt.', 'Nothing is set yet: you do that behind the link in the email. It only costs something once a server is actually added.')}</p></form>`);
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
		await sendMail({ to: email, ...(budget ? budgetLink({ link, budget: money(budget) }) : bookingLink({ link, machine: describe(size), price: money(size.price) })), headers: { 'Auto-Submitted': 'auto-generated' } });
	}
	return page(say('Link im Postfach', 'Check your inbox'), say('Nur noch ein Klick.', 'Just one more click.'), say(`Wenn ${email} für die Plattform bestellen darf, ist jetzt ein Link dorthin unterwegs. Er gilt eine Stunde.`, `If ${email} may order for the platform, a link is on its way there now. It is valid for one hour.`), 200, `
<p class="fine">${say('Nichts angekommen? Dann im Spam nachsehen oder', 'Nothing there? Check your spam folder or')} <a href="/buchen?b=${b.id}">${say('eine andere Adresse nehmen', 'use another address')}</a>. ${say('Bestellen dürfen die Adressen aus dem Vertrag.', 'The addresses in your contract may order.')}</p>`);
}

/** Schritt 3: alles auf einen Blick, dann der Knopf. */
function confirm(b: Record<string, any>, link: Record<string, any>, token: string) {
	const m = sizeOf(link.size);
	return page(say('Alles richtig?', 'Everything correct?'), say('Dann kommt der Server von allein.', 'Then the server arrives by itself.'), '', 200, `
<dl class="facts"><div><dt>${say('Für', 'For')}</dt><dd>${escape(b.company)}</dd></div><div><dt>Server</dt><dd>${say(`${m.memory} GB Arbeitsspeicher<br>${m.cpu} Kerne, ${m.disk} GB Speicher`, `${m.memory} GB of memory<br>${m.cpu} cores, ${m.disk} GB of storage`)}</dd></div><div><dt>${say('Kosten', 'Cost')}</dt><dd>${money(m.price)} ${say('im Monat, inkl. MwSt.', 'per month, incl. VAT')}</dd></div><div><dt>${say('Zahlung', 'Payment')}</dt><dd>${escape(payment().label())}</dd></div></dl>
<form method="post" action="/buchen/bestellen"><input type="hidden" name="b" value="${b.id}"><input type="hidden" name="t" value="${escape(token)}">
<button>${say('Zahlungspflichtig bestellen', 'Order and pay')}</button></form>
<p class="fine">${say('Berechnet wird auf den Tag, ab dem Moment, in dem er zur Plattform gehört. Kündigen geht jederzeit: den Server in der Console unter „Server“ zurückgeben, damit enden die Kosten. Es gelten die', 'Billed by the day, from the moment it is part of your platform. Cancel at any time: give the server back in the console under “Machines”, and the costs end. Subject to the')} <a href="${at('/rechtliches#agb')}">${say('AGB', 'Terms')}</a>.</p>`);
}

function confirmBudget(b: Record<string, any>, link: Record<string, any>, token: string) {
	return page(say('Alles richtig?', 'Everything correct?'), say('Dann bucht die Plattform selbst, wenn es eng wird.', 'Then the platform books by itself when space runs low.'), '', 200, `
<dl class="facts"><div><dt>${say('Für', 'For')}</dt><dd>${escape(b.company)}</dd></div><div><dt>Budget</dt><dd>${say('bis', 'up to')} ${money(Number(link.budget))} ${say('im Monat, inkl. MwSt.', 'per month, incl. VAT')}</dd></div><div><dt>${say('Gilt für', 'Applies to')}</dt><dd>${say('alle zusätzlichen Server zusammen', 'all additional servers together')}</dd></div><div><dt>${say('Zahlung', 'Payment')}</dt><dd>${escape(payment().label())}</dd></div></dl>
<form method="post" action="/buchen/bestellen"><input type="hidden" name="b" value="${b.id}"><input type="hidden" name="t" value="${escape(token)}">
<button>${say('Budget verbindlich festlegen', 'Set budget')}</button></form>
<p class="fine">${say('Berechnet wird nur, was dazukommt, auf den Tag. Zu jedem Server kommt eine Mail. Beenden geht jederzeit in der Console unter „Server“. Es gelten die', 'You only pay for what is added, by the day. You get an email for every server. End it at any time in the console under “Machines”. Subject to the')} <a href="${at('/rechtliches#agb')}">${say('AGB', 'Terms')}</a>.</p>`);
}

const budgetSet = (b: Record<string, any>) => (b.budget
	? page(say('Das Budget steht', 'Your budget is set'), say('Ab jetzt bucht die Plattform selbst.', 'From now on, the platform books by itself.'), say(`Bis ${money(Number(b.budget))} im Monat. Wird es eng, kommt ein Server dazu, und eine Mail sagt Bescheid. Zu tun ist nichts mehr.`, `Up to ${money(Number(b.budget))} per month. When space runs low, a server is added and you get an email. There is nothing left to do.`), 200, back(b.return_url))
	: page(say('Kein Budget mehr', 'Budget removed'), say('Die Plattform fragt wieder vorher.', 'The platform will ask you first again.'), say('Ein neues lässt sich jederzeit in der Console unter „Server“ festlegen.', 'Set a new one at any time in the console under “Machines”.'), 200, back(b.return_url)));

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
			if (first.length) await tx`UPDATE cells SET budget = ${link.budget}, budget_by = ${link.email}, budget_lang = ${language()} WHERE name = ${b.cell}`;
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
	if (!made) return page(say('Das besprechen wir kurz', 'Let’s talk about it'), say('So viele Server braucht kaum eine Firma.', 'Hardly any company needs that many servers.'), say(`Mehr als ${maxMachines} zusätzliche Server bestellt niemand ohne ein Gespräch. Eine kurze Mail an ${config.contactTo}, und wir finden, was wirklich fehlt. Bestellt wurde nichts.`, `For more than ${maxMachines} additional servers, we talk first. Send a short email to ${config.contactTo}, and we’ll find out what you really need. Nothing was ordered.`), 409, back(b.return_url));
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
		b.state === 'joined' ? [say('Der Server ist da', 'The server is here'), say('Apps laufen ab jetzt auch auf ihm.', 'Apps now run on it too.'), `${describe(m)}.`]
		: b.state === 'left' || b.state === 'ended' ? [say('Der Server ist weg', 'The server is gone'), say('Die Kosten sind beendet.', 'It no longer costs anything.'), say('Mehr Platz gibt es jederzeit wieder, in der Console unter „Server“.', 'Get more room again at any time, in the console under “Machines”.')]
		: b.state === 'failed' ? [say('Es dauert länger', 'This is taking longer'), say('Wir sehen schon nach.', 'We’re already looking into it.'), say('Der Server ist noch nicht gestartet. Bis er zur Plattform gehört, kostet er nichts, und die Plattform läuft weiter wie bisher.', 'The server hasn’t started yet. It costs nothing until it is part of your platform, and the platform keeps running as before.')]
		: [say('Bestellt', 'Ordered'), say('Der Rest geht von allein.', 'The rest happens by itself.'), say(`${describe(m)}. In etwa zehn Minuten gehört der Server zur Plattform, zu tun ist nichts mehr. Die Console zeigt, wie weit er ist.`, `${describe(m)}. In about ten minutes the server is part of your platform, there is nothing left to do. The console shows its progress.`)];
	return page(title!, hint!, text!, 200, back(b.return_url));
}

// ---------- Testzahlung (PAYMENT=test) ----------

const testBack = (v: string | null) => (v && /^\/buchen\?b=[0-9a-f-]{36}&t=[\w-]+$/.test(v) ? v : '/');

function testPayment(url: URL) {
	const to = testBack(url.searchParams.get('zurueck'));
	return page(say('Testzahlung', 'Test payment'), say('Hier fließt kein Geld.', 'No money changes hands here.'), say('Diese Seite steht dort, wo später die des Zahlungsanbieters ist.', 'This page stands in for the payment provider’s page.'), 200, `
<form method="post" action="/buchen/testzahlung"><input type="hidden" name="m" value="${escape(url.searchParams.get('m') ?? '')}"><input type="hidden" name="zurueck" value="${escape(to)}">
<button>${say('Als bezahlt melden', 'Report as paid')}</button> <a class="go quiet" href="${escape(to)}">${say('Abbrechen', 'Cancel')}</a></form>`);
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
