/**
 * Rechner dazubuchen, die Seite der Programme (die Seite für Menschen ist booking.ts).
 *
 * Die Zelle fragt uns, wir greifen nie in die Zelle. Was sie erwartet, steht in eigen-platform,
 * docs/installation.md, „Let a cell book machines“; ihr Schlüssel ist CELL_BOOKING_TOKEN:
 *   POST /api/cell/bookings             { need: { memory, cpu, disk }, return } → Link zur Buchungsseite
 *                                       { need, request, withinBudget: true } → gleich bestellt, oder 409
 *   POST /api/cell/budget               { return } → Link, unter dem ein Mensch das Budget festlegt
 *   DELETE /api/cell/budget             die Zelle bucht nicht mehr selbst
 *   GET  /api/cell/machines             gebuchte Rechner, Preis, Speicher im Plan
 *   PUT  /api/cell/machines/<id>/join   { script, key, expiresAt } Schlüssel für den Beitritt
 *   PUT  /api/cell/machines/<id>/state  { state: joining | joined | left }
 *   PUT  /api/cell/ports                { ports: ["25565/tcp"] } was ihre Apps nach außen öffnen → { open }, was davon schon durchkommt
 *   POST /api/cell/result               was auf der Zelle läuft (fleet.ts)
 *
 * Das Programm provision (eigen-hosting) hält die Zugänge zu den Anbietern, startet und löscht die
 * Rechner; sein Schlüssel ist HOSTING_ACCESS:
 *   PUT    /api/hosting/cells/<name>    { company, contacts, files?, token?, early? } eine Zelle anlegen oder ändern; early: unsere eigene Produktion, sie bekommt Releases zuerst
 *   DELETE /api/hosting/cells/<name>    die Zelle ist nicht mehr bei uns
 *   GET    /api/hosting/work            was zu tun ist, je Zelle
 *   PUT    /api/hosting/ports/<name>    { ports, open } die Firewall ist so weit, oder { ports, problem }
 *   PUT    /api/hosting/machines/<id>   { state: starting | booked | failed | ended, problem? }; left mit problem: Er lässt sich nicht löschen
 *   GET    /api/hosting/billing?month=2026-12
 *   GET    /api/hosting/fleet, PUT /api/hosting/releases/<version>  Zellen und Releases (fleet.ts)
 *
 * Weg eines Rechners: unpaid → booked (bezahlt, wartet auf den Schlüssel der Zelle) → starting →
 * joining → joined → left (die Zelle hat ihn hergegeben) → ended. Dazwischen failed. Bezahlt wird
 * von joined bis left, auf den Tag.
 */
import { fitting, machineSizes, maxMachines, vat, type MachineSize } from '../../website/src/data/machines';
import { config, databaseReady } from './config';
import { database } from './db';
import { decide, fleet, report } from './fleet';
import { bearer, body, json, sameSecret, validEmail } from './http';
import { sendMail, tellUs } from './mail';
import { bookingDone } from './mails';
import { inLanguage, language, money, say } from './language';
import { payment } from './payments';

const GB = 2 ** 30;
/** So lange gilt eine Anfrage aus der Console. */
const bookingHours = 24;
/** Nach so vielen Minuten ohne Beitritt fängt ein Rechner von vorn an, nach drei Versuchen sieht ein Mensch nach. */
const joinMinutes = 40;
const maxTries = 3;

export const hash = (token: string) => new Bun.CryptoHasher('sha256').update(token).digest('hex');
export const sizeOf = (size: string): MachineSize => {
	const found = machineSizes.find((m) => m.size === size);
	if (!found) throw new Error(`Größe ${size} gibt es nicht`);
	return found;
};
const isId = (v: string | undefined): v is string => !!v && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const spec = (m: MachineSize, price = m.price) => ({ memory: m.memory * GB, cpu: m.cpu, disk: m.disk * GB, price, currency: 'EUR' });
export const describe = (m: MachineSize) => say(`${m.memory} GB Arbeitsspeicher, ${m.cpu} Kerne, ${m.disk} GB Speicher`, `${m.memory} GB of memory, ${m.cpu} cores, ${m.disk} GB of storage`);
/** Name des Rechners in der Zelle und beim Anbieter: der erste heißt dort anders, der zweite ist die 2. */
export const machineName = (cell: string, number: number) => `${cell}-${number}`;

/** Ports wie 25565/tcp, jeder einmal und immer in derselben Reihenfolge; null: Das sind keine. */
const portList = (v: unknown): string[] | null =>
	Array.isArray(v) && v.length <= 1000 && v.every((p) => typeof p === 'string' && /^[1-9]\d{0,4}\/(tcp|udp)$/.test(p) && parseInt(p) <= 65535) ? [...new Set(v as string[])].sort() : null;

// ---------- Zelle ----------

export async function cellApi(req: Request, url: URL): Promise<Response> {
	if (!databaseReady()) return json(503, { error: 'unavailable' });
	const token = bearer(req);
	const sql = await database();
	const [cell] = token ? await sql`SELECT * FROM cells WHERE token_hash = ${hash(token)} AND ended_at IS NULL` : [];
	if (!cell) return json(401, { error: 'unauthorized' });
	const [, , , what, id, field] = url.pathname.split('/');
	const route = `${req.method} ${what}${id ? '/' : ''}${field ?? ''}`;

	if (route === 'POST bookings') {
		const data = await body(req, 5_000);
		const need = (data?.need ?? {}) as Record<string, unknown>;
		const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
		const size = fitting({ memory: number(need.memory), cpu: number(need.cpu), disk: number(need.disk) });
		if (data?.withinBudget === true) {
			if (typeof data.request !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(data.request)) return json(400, { error: 'request' });
			return orderWithinBudget(cell, size, data.request);
		}
		return json(201, { ...(await ask(cell.name, 'machine', size, data?.return)), machine: spec(size) });
	}
	if (route === 'POST budget') return json(201, await ask(cell.name, 'budget', machineSizes[0]!, (await body(req, 5_000))?.return));
	if (route === 'DELETE budget') {
		// Weniger ausgeben darf jeder Admin der Zelle, mehr nur, wer für sie bestellen darf (booking.ts).
		await sql`UPDATE cells SET budget = NULL WHERE name = ${cell.name}`;
		return json(200, { ok: true });
	}

	if (route === 'PUT ports') {
		const data = await body(req, 20_000);
		const ports = portList(data?.ports);
		if (!ports) return json(400, { error: 'ports' });
		await sql`UPDATE cells SET ports = ${sql.array(ports, 'TEXT')} WHERE name = ${cell.name}`;
		return json(200, { open: ports.filter((p) => cell.ports_open.includes(p)) });
	}

	if (route === 'POST result') return report(cell, await body(req, 20_000));

	if (route === 'GET machines') {
		// Beitritt überfällig: Nur wenn die Zelle seitdem mehrmals gefragt und nichts vom Beitritt
		// gesagt hat, gilt der Rechner als nicht angekommen (hosting/work, restart). War nur unsere
		// Seite weg, meldet sie den Beitritt jetzt erst.
		await sql`UPDATE machines SET looks = looks + 1 WHERE cell = ${cell.name} AND state = 'starting' AND changed_at < now() - ${`${joinMinutes} minutes`}::interval`;
		const rows = await sql`SELECT * FROM machines WHERE cell = ${cell.name} AND state <> 'unpaid' AND (state <> 'ended' OR changed_at > now() - interval '30 days') ORDER BY number`;
		return json(200, {
			offer: spec(machineSizes[0]!),
			...(cell.files ? { files: cell.files } : {}),
			...(cell.budget ? { budget: { limit: Number(cell.budget), used: await monthly(sql, cell.name), currency: 'EUR' } } : {}),
			machines: rows.map((m: Record<string, any>) => ({
				id: m.id,
				booking: m.booking,
				name: machineName(cell.name, m.number),
				state: ['booked', 'failed', 'ended'].includes(m.state) ? m.state : 'starting',
				...(m.problem ? { problem: m.problem } : {}),
				...spec(sizeOf(m.size), Number(m.price)),
			})),
		});
	}

	if (!isId(id)) return json(404, { error: 'not found' });
	const data = await body(req, 5_000);
	if (route === 'PUT machines/join') {
		const until = new Date(String(data?.expiresAt));
		if (typeof data?.script !== 'string' || !/^https:\/\/[a-z0-9.-]+\/v0\/nodes\/join\.sh$/.test(data.script) || typeof data.key !== 'string' || !/^[a-z0-9]{6}\.[a-z0-9]{16}$/.test(data.key) || !(until.getTime() > Date.now()))
			return json(400, { error: 'join' });
		const done = await sql`UPDATE machines SET join_script = ${data.script}, join_key = ${data.key}, join_until = ${until} WHERE id = ${id} AND cell = ${cell.name} AND state = 'booked' RETURNING id`;
		return done.length ? json(200, { ok: true }) : json(409, { error: 'state' });
	}
	if (route === 'PUT machines/state') {
		const state = data?.state;
		if (state !== 'joining' && state !== 'joined' && state !== 'left') return json(400, { error: 'state' });
		// Vorwärts, nie zurück; dasselbe noch einmal ist in Ordnung.
		const from = { joining: ['booked', 'starting', 'failed'], joined: ['booked', 'starting', 'joining', 'failed'], left: ['joining', 'joined'] }[state];
		await sql`
			UPDATE machines SET state = ${state}, problem = NULL, changed_at = now(),
				joined_at = CASE WHEN ${state} = 'joined' THEN now() ELSE joined_at END,
				left_at = CASE WHEN ${state} = 'left' THEN now() ELSE left_at END
			WHERE id = ${id} AND cell = ${cell.name} AND state = ANY(${sql.array(from, 'TEXT')})`;
		const [m] = await sql`SELECT state FROM machines WHERE id = ${id} AND cell = ${cell.name}`;
		return m ? json(200, { ok: true }) : json(404, { error: 'not found' });
	}
	return json(404, { error: 'not found' });
}

/** Eine Anfrage, noch keine Bestellung: Der Link führt auf die Buchungsseite. */
async function ask(cell: string, kind: 'machine' | 'budget', size: MachineSize, back: unknown) {
	const sql = await database();
	// Der Weg zurück führt in die Console, sonst nirgendwohin.
	const to = typeof back === 'string' && /^https:\/\/console\.[a-z0-9.-]+\/[a-z/-]*$/.test(back) ? back : null;
	const [row] = await sql`
		INSERT INTO bookings (cell, kind, size, return_url, expires_at)
		VALUES (${cell}, ${kind}, ${size.size}, ${to}, now() + ${`${bookingHours} hours`}::interval) RETURNING id, expires_at`;
	return { id: row.id as string, url: `${config.publicUrl}/buchen?b=${row.id}`, expiresAt: new Date(row.expires_at).toISOString() };
}

/** Was die dazugebuchten Rechner einer Zelle zusammen im Monat kosten. Daran misst sich das Budget. */
export async function monthly(sql: Bun.SQL, cell: string): Promise<number> {
	const [row] = await sql`SELECT coalesce(sum(price), 0) AS sum FROM machines WHERE cell = ${cell} AND state NOT IN ('unpaid', 'left', 'ended')`;
	return Number(row.sum);
}

/** Einen Rechner anlegen, unbezahlt. Eine Zelle nach der anderen: Nummer, Obergrenze und Budget
 *  zählen, was schon da ist. null: Es sind genug. */
export async function addMachine(tx: Bun.SQL, cell: string, booking: string, size: MachineSize, by: string, lang: string = language()): Promise<{ id: string; number: number; state: string } | null> {
	const [count] = await tx`SELECT count(*) FILTER (WHERE state NOT IN ('ended', 'unpaid'))::int AS now, coalesce(max(number), 1)::int AS last FROM machines WHERE cell = ${cell}`;
	if (count.now >= maxMachines) return null;
	const [row] = await tx`
		INSERT INTO machines (cell, booking, number, size, price, state, ordered_by, lang)
		VALUES (${cell}, ${booking}, ${count.last + 1}, ${size.size}, ${size.price}, 'unpaid', ${by}, ${lang}) RETURNING id, number, state`;
	return row;
}

/** Die Zelle bucht selbst, bis zum Budget. Dieselbe Kennung noch einmal ist dieselbe Bestellung. */
async function orderWithinBudget(cell: Record<string, any>, size: MachineSize, request: string) {
	const sql = await database();
	const made = await sql.begin(async (tx) => {
		const [now] = await tx`SELECT budget, budget_by, budget_lang FROM cells WHERE name = ${cell.name} FOR UPDATE`;
		const [again] = await tx`SELECT b.id AS booking, b.expires_at, m.id, m.number, m.state, m.size, m.price FROM bookings b JOIN machines m ON m.booking = b.id WHERE b.cell = ${cell.name} AND b.request = ${request}`;
		if (again) return { ...again, by: now.budget_by };
		if (!now.budget || (await monthly(tx, cell.name)) + size.price > Number(now.budget)) return null;
		const [b] = await tx`INSERT INTO bookings (cell, size, request, expires_at) VALUES (${cell.name}, ${size.size}, ${request}, now() + ${`${bookingHours} hours`}::interval) RETURNING id, expires_at`;
		const m = await addMachine(tx, cell.name, b.id, size, now.budget_by, now.budget_lang);
		// Nichts hängen lassen: Ohne Rechner auch keine Anfrage.
		if (!m) await tx`DELETE FROM bookings WHERE id = ${b.id}`;
		return m && { ...m, booking: b.id, expires_at: b.expires_at, size: size.size, price: size.price, by: now.budget_by };
	});
	if (!made) return json(409, { error: 'budget' });
	if (made.state === 'unpaid') {
		if (!(await payment().charge({ machine: made.id, company: cell.company, email: made.by, price: Number(made.price) }))) return json(402, { error: 'payment' });
		await paidAndTold(made.id, true);
	}
	return json(201, { id: made.booking, expiresAt: new Date(made.expires_at).toISOString(), machine: spec(sizeOf(made.size), Number(made.price)) });
}

// ---------- Programm provision ----------

export async function hostingApi(req: Request, url: URL): Promise<Response> {
	if (!config.hostingToken) return json(404, { error: 'not found' });
	if (!sameSecret(bearer(req), config.hostingToken)) return json(401, { error: 'unauthorized' });
	if (!databaseReady()) return json(503, { error: 'unavailable' });
	const sql = await database();
	const [, , , what, id] = url.pathname.split('/');
	const route = `${req.method} ${what}`;

	if (route === 'PUT cells') {
		const data = await body(req, 10_000);
		const contacts = Array.isArray(data?.contacts) ? data.contacts.map((c) => String(c).trim().toLowerCase()) : [];
		const files = data?.files ? String(data.files) : null;
		const token = data?.token ? String(data.token) : '';
		// Kurz genug, dass <name>-<Nummer> ein Name beim Anbieter bleibt (eigen-hosting, customer).
		if (!id || !/^[a-z][a-z0-9-]{0,28}[a-z0-9]$/.test(id)) return json(400, { error: 'name' });
		if (typeof data?.company !== 'string' || !data.company.trim() || data.company.length > 200) return json(400, { error: 'company' });
		if (!contacts.length || !contacts.every(validEmail)) return json(400, { error: 'contacts' });
		if (files && !/^[1-9][0-9]{0,6}(Gi|Ti)$/.test(files)) return json(400, { error: 'files' });
		const [have] = await sql`SELECT token_hash FROM cells WHERE name = ${id}`;
		if (token ? !/^[A-Za-z0-9._~+/=-]{20,}$/.test(token) : !have) return json(400, { error: 'token' });
		const tokenHash = token ? hash(token) : have.token_hash;
		await sql`
			INSERT INTO cells (name, company, contacts, files, token_hash, early)
			VALUES (${id}, ${data.company.trim()}, ${sql.array(contacts, 'TEXT')}, ${files}, ${tokenHash}, ${data.early === true})
			ON CONFLICT (name) DO UPDATE SET early = EXCLUDED.early, company = EXCLUDED.company, contacts = EXCLUDED.contacts, files = EXCLUDED.files, token_hash = EXCLUDED.token_hash, ended_at = NULL`;
		return json(200, { ok: true });
	}
	if (route === 'DELETE cells') {
		// Mit der Zelle gehen ihre Rechner (tofu destroy im Ordner des Kunden).
		await sql`UPDATE machines SET state = 'ended', join_key = NULL, left_at = coalesce(left_at, now()), changed_at = now() WHERE cell = ${id ?? ''} AND state <> 'ended'`;
		const done = await sql`UPDATE cells SET ended_at = now(), budget = NULL, ports = '{}', ports_done = '{}', ports_open = '{}', ports_problem = NULL WHERE name = ${id ?? ''} AND ended_at IS NULL RETURNING name`;
		return done.length ? json(200, { ok: true }) : json(404, { error: 'not found' });
	}
	if (route === 'GET work') {
		const rows = await sql`SELECT m.* FROM machines m JOIN cells c ON c.name = m.cell AND c.ended_at IS NULL WHERE m.state NOT IN ('unpaid', 'ended') ORDER BY m.cell, m.number`;
		// Ging es zuletzt nicht, versucht provision es alle zehn Minuten wieder, nicht bei jedem Durchgang.
		const firewalls = await sql`SELECT name, ports FROM cells WHERE ended_at IS NULL AND ports <> ports_done AND (ports_problem IS NULL OR ports_at < now() - interval '10 minutes')`;
		const ports = new Map<string, string[]>(firewalls.map((c: Record<string, any>) => [c.name, [...c.ports]]));
		const cells = new Map<string, object[]>(firewalls.map((c: Record<string, any>) => [c.name, []]));
		const busy = new Set<string>(ports.keys());
		for (const m of rows) {
			const ready = m.state === 'booked' && m.join_key && new Date(m.join_until).getTime() > Date.now() + 10 * 60_000;
			const late = m.state === 'starting' && m.looks >= 4;
			// none: Beim Anbieter soll davon nichts stehen, auch kein Rest eines Fehlversuchs.
			const action = ready ? 'start' : m.state === 'left' ? 'remove' : late ? 'restart' : m.state === 'booked' || m.state === 'failed' ? 'none' : 'keep';
			if (action !== 'keep' && action !== 'none') busy.add(m.cell);
			const list = cells.get(m.cell) ?? [];
			list.push({ id: m.id, name: machineName(m.cell, m.number), size: m.size, action, ...(ready ? { script: m.join_script, key: m.join_key } : {}) });
			cells.set(m.cell, list);
		}
		return json(200, { cells: [...cells].filter(([name]) => busy.has(name)).map(([name, machines]) => ({ name, machines, ...(ports.has(name) ? { ports: ports.get(name) } : {}) })) });
	}
	if (route === 'PUT ports') {
		const data = await body(req, 40_000);
		const ports = portList(data?.ports);
		const problem = typeof data?.problem === 'string' ? data.problem.slice(0, 300) : null;
		const open = problem ? [] : portList(data?.open);
		if (!ports || !open) return json(400, { error: 'ports' });
		const [was] = await sql`SELECT ports_problem FROM cells WHERE name = ${id ?? ''} AND ended_at IS NULL`;
		if (!was) return json(404, { error: 'not found' });
		if (problem) {
			await sql`UPDATE cells SET ports_problem = ${problem}, ports_at = now() WHERE name = ${id!}`;
			if (!was.ports_problem) await tellUs(`Ports der Zelle ${id} lassen sich nicht öffnen`, `Apps der Zelle ${id} brauchen ${ports.join(', ') || 'keine Ports mehr'}, und die Firewall beim Anbieter lässt sich nicht ändern.\n\n${problem}\n\nprovision versucht es alle zehn Minuten weiter.`);
		} else {
			await sql`UPDATE cells SET ports_done = ${sql.array(ports, 'TEXT')}, ports_open = ${sql.array(open, 'TEXT')}, ports_problem = NULL, ports_at = now() WHERE name = ${id!}`;
		}
		return json(200, { ok: true });
	}
	if (route === 'PUT machines' && isId(id)) {
		const data = await body(req, 5_000);
		const state = data?.state;
		const from = { starting: ['booked'], booked: ['booked', 'starting', 'failed'], failed: ['booked', 'starting'], left: ['left'], ended: ['left', 'failed'] }[String(state)];
		if (!from) return json(400, { error: 'state' });
		const problem = typeof data?.problem === 'string' ? data.problem.slice(0, 300) : null;
		// booked heißt: noch einmal. Der dritte Fehlschlag wartet auf einen Menschen; der setzt nach
		// failed wieder auf booked, und es zählt von vorn. Der Schlüssel bleibt, solange er gilt: Die
		// Zelle gibt erst kurz vor seinem Ende einen neuen heraus.
		const [was] = await sql`SELECT problem FROM machines WHERE id = ${id}`;
		const [m] = await sql`
			UPDATE machines SET
				state = CASE WHEN ${state} = 'booked' AND state <> 'failed' AND tries + 1 >= ${maxTries} THEN 'failed' ELSE ${state} END,
				tries = CASE WHEN ${state} <> 'booked' THEN tries WHEN state = 'failed' THEN 0 ELSE tries + 1 END,
				problem = ${problem}, looks = 0, changed_at = now(),
				join_key = CASE WHEN ${state} = 'booked' THEN join_key END
			WHERE id = ${id} AND state = ANY(${sql.array(from, 'TEXT')})
			RETURNING cell, number, state, problem`;
		if (!m) return json(409, { error: 'state' });
		if (m.state === 'failed')
			await tellUs(`Rechner ${machineName(m.cell, m.number)} kommt nicht an`, `Die Zelle ${m.cell} hat einen Rechner gebucht, und er startet nicht.\n\n${m.problem ?? 'Ohne Angabe.'}\n\nNachsehen, dann noch einmal: provision retry ${id}`);
		if (m.state === 'left' && problem && !was?.problem)
			await tellUs(`Rechner ${machineName(m.cell, m.number)} lässt sich nicht löschen`, `Die Zelle ${m.cell} hat ihn hergegeben und zahlt nicht mehr, beim Anbieter läuft er weiter.\n\n${problem}\n\nprovision versucht es weiter.`);
		return json(200, { ok: true, state: m.state });
	}
	if (route === 'GET fleet') return fleet();
	if (route === 'PUT releases') return decide(req, id);
	if (route === 'GET billing') {
		const month = url.searchParams.get('month') ?? '';
		if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return json(400, { error: 'month' });
		return json(200, await billing(month));
	}
	return json(404, { error: 'not found' });
}

/** Was die Rechner in einem Monat kosten, auf den Tag (UTC); der Tag, an dem einer ankommt, zählt, der, an dem er geht, auch. */
async function billing(month: string) {
	const sql = await database();
	const [y, mo] = month.split('-').map(Number) as [number, number];
	const start = Date.UTC(y, mo - 1, 1);
	const end = Date.UTC(y, mo, 1);
	const day = 24 * 3600_000;
	const days = (end - start) / day;
	const rows = await sql`
		SELECT m.*, c.company FROM machines m JOIN cells c ON c.name = m.cell
		WHERE m.joined_at < ${new Date(end)} AND (m.left_at IS NULL OR m.left_at >= ${new Date(start)}) ORDER BY m.cell, m.number`;
	const floor = (t: number) => Math.floor(t / day) * day;
	const lines = rows.map((m: Record<string, any>) => {
		const from = Math.max(start, floor(new Date(m.joined_at).getTime()));
		const to = m.left_at ? Math.min(end, floor(new Date(m.left_at).getTime()) + day) : Math.min(end, floor(Date.now()) + day);
		const used = Math.max(0, Math.round((to - from) / day));
		const gross = Math.round((Number(m.price) * 100 * used) / days);
		return { cell: m.cell, company: m.company, machine: machineName(m.cell, m.number), size: m.size, days: used, of: days, grossCents: gross, netCents: Math.round(gross / (1 + vat)) };
	});
	return { month, currency: 'EUR', lines, grossCents: lines.reduce((s: number, l: { grossCents: number }) => s + l.grossCents, 0) };
}

/** Bezahlt: Ab jetzt wartet der Rechner nur noch auf den Schlüssel der Zelle, und die Bestätigung geht
 *  raus. Ein Zahlungsanbieter ruft das aus seinem Webhook. itself: Die Zelle hat selbst gebucht. */
export async function paidAndTold(machine: string, itself = false) {
	const sql = await database();
	const done = await sql`UPDATE machines SET state = 'booked', changed_at = now() WHERE id = ${machine} AND state = 'unpaid' RETURNING id`;
	if (!done.length) return;
	const [m] = await sql`SELECT m.*, c.company, c.budget FROM machines m JOIN cells c ON c.name = m.cell WHERE m.id = ${machine}`;
	const mail = inLanguage(m.lang, () => bookingDone({ company: m.company, machine: describe(sizeOf(m.size)), price: money(Number(m.price)), name: machineName(m.cell, m.number), budget: itself ? money(Number(m.budget)) : undefined }));
	await sendMail({ to: m.ordered_by, ...mail, headers: { 'Auto-Submitted': 'auto-generated' } }).catch((error) => console.error('booking mail failed', machine, error));
}

/** Anfragen, aus denen nichts wurde, und Links, die abgelaufen sind. */
export async function pruneBookings() {
	if (!databaseReady()) return;
	const sql = await database();
	await sql`DELETE FROM booking_links WHERE expires_at < now() - interval '1 day'`;
	await sql`DELETE FROM machines WHERE state = 'unpaid' AND changed_at < now() - interval '2 days'`;
	await sql`DELETE FROM bookings b WHERE expires_at < now() - interval '7 days' AND NOT EXISTS (SELECT 1 FROM machines m WHERE m.booking = b.id)`;
	await sql`UPDATE machines SET join_key = NULL WHERE join_until < now()`;
}
