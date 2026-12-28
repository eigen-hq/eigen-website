/**
 * Der ganze Weg eines dazugebuchten Rechners, von der Console bis zum Ende der Kosten, und der eines
 * Releases, von der eigenen Produktion bis zu den Kunden, gegen eine leere Postgres und einen Mailserver, der nur mitliest:
 *   TEST_DATABASE_URL=postgres://… bun test
 */
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createServer } from 'node:net';
import { inLanguage } from '../src/language';

const databaseUrl = process.env.TEST_DATABASE_URL;
const run = databaseUrl ? test : test.skip;
const mails: { to: string; text: string }[] = [];
let postDown = false;
const smtp = createServer((socket) => {
	let data = false;
	let to = '';
	let text = '';
	socket.write('220 test\r\n');
	socket.on('data', (chunk) => {
		for (const line of chunk.toString().split('\r\n')) {
			if (data) {
				if (line !== '.') { text += `${line}\n`; continue; }
				mails.push({ to, text: text.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) });
				[data, text] = [false, ''];
				socket.write('250 ok\r\n');
			} else if (/^EHLO|^HELO|^MAIL|^RSET/i.test(line)) socket.write(postDown && /^MAIL/i.test(line) ? '451 later\r\n' : '250 ok\r\n');
			else if (/^RCPT/i.test(line)) { to = /<(.*)>/.exec(line)?.[1] ?? ''; socket.write('250 ok\r\n'); }
			else if (/^DATA/i.test(line)) { data = true; socket.write('354 go\r\n'); }
			else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
		}
	});
});

let cells: typeof import('../src/cells');
let pages: typeof import('../src/booking');
let fleet: typeof import('../src/fleet');
let sql: Bun.SQL;
const base = 'https://eigen.test';
const day = 24 * 3600_000;
const cellKey = 'the-key-of-the-cell-acme';

beforeAll(async () => {
	if (!databaseUrl) return;
	await new Promise<void>((ok) => smtp.listen(0, '127.0.0.1', ok));
	Object.assign(process.env, {
		DATABASE_URL: databaseUrl, PUBLIC_URL: base, HOSTING_ACCESS: 'the-key-of-provision',
		SMTP_HOST: '127.0.0.1', SMTP_PORT: String((smtp.address() as { port: number }).port), SMTP_USER: '', MAIL_FROM: 'web@eigen.test',
	});
	cells = await import('../src/cells');
	pages = await import('../src/booking');
	fleet = await import('../src/fleet');
	sql = await (await import('../src/db')).database();
	await sql`TRUNCATE cells, bookings, booking_links, machines, releases, release_failures`;
});
afterAll(() => void smtp.close());

const call = async (api: 'cell' | 'hosting', method: string, path: string, data?: object, key = api === 'cell' ? cellKey : 'the-key-of-provision') => {
	const url = new URL(`${base}/api/${api}/${path}`);
	const req = new Request(url, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: data && JSON.stringify(data) });
	const res = await (api === 'cell' ? cells.cellApi : cells.hostingApi)(req, url);
	return { status: res.status, body: (await res.json()) as any };
};
const page = async (path: string, form?: Record<string, string>) => {
	const url = new URL(path, base);
	const res = await pages.booking(new Request(url, form ? { method: 'POST', body: new URLSearchParams(form) } : {}), url, '192.0.2.1');
	return { status: res.status, to: res.headers.get('location'), text: await res.text() };
};
const link = () => new URL(/https:\/\/eigen\.test\/buchen\?b=\S+/.exec(mails.at(-1)!.text)![0]);
const need = { memory: 6 * 2 ** 30, cpu: 0, disk: 0 };
const joined = async (id: string) => {
	for (const state of ['joining', 'joined']) expect((await call('cell', 'PUT', `machines/${id}/state`, { state })).status).toBe(200);
};
const key = { script: 'https://api.acme.example/v0/nodes/join.sh', key: 'abcdef.0123456789abcdef', expiresAt: new Date(Date.now() + 3600_000).toISOString() };

run('ein Mensch bucht, die Zelle nimmt den Rechner auf und gibt ihn wieder her', async () => {
	expect((await call('cell', 'GET', 'machines')).status).toBe(401);
	expect((await call('hosting', 'GET', 'work', undefined, 'wrong')).status).toBe(401);
	expect(await call('hosting', 'PUT', 'cells/acme', { company: 'Acme GmbH', contacts: ['anna@acme.example'], files: '500Gi', token: cellKey })).toEqual({ status: 200, body: { ok: true } });
	expect((await call('cell', 'GET', 'machines')).body).toMatchObject({ offer: { price: 59, cpu: 4 }, files: '500Gi', machines: [] });

	const asked = await call('cell', 'POST', 'bookings', { need, return: 'https://console.acme.example/machines' });
	expect(asked).toMatchObject({ status: 201, body: { machine: { price: 59, memory: 16 * 2 ** 30 } } });
	const b = asked.body.id as string;
	expect((await page(`/buchen?b=${b}`)).text).toContain('Dieser Server passt.');

	// Wer nicht bestellen darf, bekommt keine Mail, und die Seite verrät es nicht.
	const other = await page('/buchen', { b, email: 'eve@evil.example', size: 'm' });
	expect(mails).toHaveLength(0);
	const mine = await page('/buchen', { b, email: 'Anna@acme.example', size: 'l' });
	expect(mine.text.replace('anna@acme', '')).toBe(other.text.replace('eve@evil', ''));
	expect(mails.at(-1)!.to).toBe('anna@acme.example');

	// Ansehen bestellt nichts, auch nicht für einen Virenscanner.
	const confirm = await page(link().pathname + link().search);
	expect(confirm.text).toContain('Zahlungspflichtig bestellen');
	expect((await call('cell', 'GET', 'machines')).body.machines).toEqual([]);
	expect((await page('/buchen/bestellen', { b, t: 'wrong' })).status).toBe(410);

	// Zwei Klicks sind eine Bestellung.
	const t = link().searchParams.get('t')!;
	const twice = await Promise.all([page('/buchen/bestellen', { b, t }), page('/buchen/bestellen', { b, t })]);
	expect(twice.map((r) => r.status)).toEqual([303, 303]);
	const { machines } = (await call('cell', 'GET', 'machines')).body;
	expect(machines).toMatchObject([{ booking: b, name: 'acme-2', state: 'booked', price: 99 }]);
	expect(mails).toHaveLength(2);
	const { id } = machines[0];

	// Ohne Schlüssel der Zelle gibt es nichts zu tun.
	expect((await call('hosting', 'GET', 'work')).body.cells).toEqual([]);
	expect((await call('cell', 'PUT', `machines/${id}/join`, { ...key, script: 'https://evil.example/x' })).status).toBe(400);
	expect((await call('cell', 'PUT', `machines/${id}/join`, key)).status).toBe(200);
	expect((await call('hosting', 'GET', 'work')).body.cells).toEqual([{ name: 'acme', machines: [{ id, name: 'acme-2', size: 'l', action: 'start', script: key.script, key: key.key }] }]);

	// Zwei Fehlschläge sind ein neuer Versuch, der dritte ruft einen Menschen.
	for (const state of ['booked', 'booked', 'failed']) expect((await call('hosting', 'PUT', `machines/${id}`, { state: 'booked', problem: 'No server free.' })).body.state).toBe(state);
	expect(mails.at(-1)!.to).toBe('contact@eigen-platform.com');
	expect((await call('hosting', 'PUT', `machines/${id}`, { state: 'booked' })).body.state).toBe('booked');
	await call('cell', 'PUT', `machines/${id}/join`, key);
	expect((await call('hosting', 'PUT', `machines/${id}`, { state: 'starting' })).status).toBe(200);
	expect((await sql`SELECT join_key FROM machines`)[0].join_key).toBeNull();
	expect((await page(`/buchen?b=${b}`)).text).toContain('Bestellt');

	await joined(id);
	expect((await page(`/buchen?b=${b}`)).text).toContain('Der Server ist da');
	// Zurück geht nichts: Was in der Zelle ist, startet nicht noch einmal.
	expect((await call('hosting', 'PUT', `machines/${id}`, { state: 'booked' })).status).toBe(409);
	await sql`UPDATE machines SET joined_at = '2026-11-21T12:00:00Z'`;
	expect((await call('hosting', 'GET', 'billing?month=2026-11')).body.lines).toMatchObject([{ days: 10, of: 30, grossCents: 3300, netCents: 2773 }]);
	expect((await call('cell', 'PUT', `machines/${id}/state`, { state: 'left' })).status).toBe(200);
	expect((await call('hosting', 'GET', 'work')).body.cells[0].machines).toMatchObject([{ action: 'remove' }]);
	expect((await call('hosting', 'PUT', `machines/${id}`, { state: 'ended' })).status).toBe(200);
	expect((await call('cell', 'GET', 'machines')).body.machines).toMatchObject([{ state: 'ended' }]);
	expect((await call('hosting', 'GET', 'work')).body.cells).toEqual([]);
});

run('die Zelle bucht selbst, bis zum Budget', async () => {
	const book = (request: string) => call('cell', 'POST', 'bookings', { need, request, withinBudget: true });
	expect((await book('request-1')).status).toBe(409);
	const { id: b } = (await call('cell', 'POST', 'budget', { return: 'https://console.acme.example/machines' })).body;
	expect((await page(`/buchen?b=${b}`)).text).toContain('Die Plattform bucht selbst');
	await inLanguage('en', () => page('/buchen', { b, email: 'anna@acme.example', size: 'm' }));
	expect(mails.at(-1)!.text).toContain('Budget for your platform');
	expect((await page(link().pathname + link().search)).text).toContain('Budget verbindlich festlegen');
	const english = (await inLanguage('en', () => page(link().pathname + link().search))).text;
	for (const text of ['<html lang="en">', 'Set budget', 'up to €59 per month', '/en/legal#terms']) expect(english).toContain(text);
	expect((await book('request-1')).status).toBe(409);
	await inLanguage('en', () => page('/buchen/bestellen', { b, t: link().searchParams.get('t')! }));
	expect((await call('cell', 'GET', 'machines')).body.budget).toEqual({ limit: 59, used: 0, currency: 'EUR' });

	// Dieselbe Kennung ist dieselbe Bestellung, auch gleichzeitig; mehr als das Budget geht nicht.
	const before = mails.length;
	const all = await Promise.all(['request-1', 'request-1', 'request-2'].map(book));
	expect(all.map((r) => r.status).sort()).toEqual(expect.arrayContaining([409]));
	expect(all.filter((r) => r.status === 201).length).toBeGreaterThan(0);
	const now = (await call('cell', 'GET', 'machines')).body;
	expect(now.budget.used).toBe(59);
	expect(now.machines.filter((m: { state: string }) => m.state !== 'ended')).toMatchObject([{ name: 'acme-3', state: 'booked' }]);
	expect(mails).toHaveLength(before + 1);
	// Bucht die Plattform später selbst, schreibt sie in der Sprache, in der das Budget festgelegt wurde.
	expect(mails.at(-1)!.text).toContain('so it booked another server');

	expect((await call('cell', 'DELETE', 'budget')).status).toBe(200);
	expect((await call('cell', 'GET', 'machines')).body.budget).toBeUndefined();
	expect((await page(`/buchen?b=${b}`)).text).toContain('Kein Budget mehr');
	expect((await call('hosting', 'DELETE', 'cells/acme')).status).toBe(200);
	expect((await call('cell', 'GET', 'machines')).status).toBe(401);
	await cells.pruneBookings();
});

run('wer sich auf Englisch einträgt, bleibt auf Englisch', async () => {
	await sql`DELETE FROM waitlist WHERE email = 'sam@example.com'`;
	const { api } = await import('../src/api');
	const ask = (path: string, init?: RequestInit) => api(new Request(base + path, init), new URL(base + path), '192.0.2.7');
	const joined = await ask('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify({ email: 'sam@example.com', plan: 'pro', lang: 'en' }) });
	expect(joined.status).toBe(200);
	expect(mails.at(-1)!.text).toContain('Click this link');
	const links = [...mails.at(-1)!.text.matchAll(/https:\/\/eigen\.test(\/api\/waitlist\/\S+?)(?=["\s>])/g)].map((m) => m[1]!);
	const to = async (part: string) => (await ask(links.find((l) => l.includes(part))!)).headers.get('Location');
	expect(await to('confirm')).toMatch(/^\/en\/waitlist\?bestaetigt=/);
	expect(await to('leave')).toMatch(/^\/en\/waitlist\?austragen=/);
});

run('ein Release läuft erst bei uns, dann bei den Kunden, und hält an, wenn es irgendwo zurückgeht', async () => {
	await sql`TRUNCATE cells, bookings, booking_links, machines, releases, release_failures`;
	mails.length = 0;
	const cell = async (name: string, early = false) =>
		expect((await call('hosting', 'PUT', `cells/${name}`, { company: name, contacts: ['anna@acme.example'], token: `the-key-of-the-cell-${name}`, early })).status).toBe(200);
	const says = async (name: string, data: object) => expect((await call('cell', 'POST', 'result', { state: 'ready', healthy: true, ...data }, `the-key-of-the-cell-${name}`)).status).toBe(200);
	const verdict = async (version: string, urgent = '') => ((await (await fleet.releaseApi(new URL(`${base}/api/releases/${version}${urgent}`))).json()) as any).verdict;
	const later = (hours: number) => sql`UPDATE cells SET well_since = well_since - ${`${hours} hours`}::interval`;
	// Ohne eigene Produktion probiert es niemand vorher: Es ist gleich frei. Mit ihr beginnt die Probe, auch bevor sie sich meldet.
	expect(await verdict('v0.6.0')).toBe('go');
	await cell('acme');
	expect(await verdict('v0.6.0')).toBe('go');
	await cell('eigen', true);
	expect(await verdict('v0.6.0')).toBe('wait');
	await cell('beta');
	expect((await fleet.releaseApi(new URL(`${base}/api/releases/latest`))).status).toBe(404);
	expect((await call('cell', 'POST', 'result', { release: 'v0.6.0' })).status).toBe(400);

	// Der Kunde hat es vor uns: Das zählt nicht. Bei uns muss es einen Tag lang laufen, ohne Störung.
	await says('acme', { release: 'v0.6.0' });
	await says('beta', { release: 'v0.5.0' });
	expect(await verdict('v0.6.0')).toBe('wait');
	await says('eigen', { release: 'v0.6.0' });
	await later(3);
	expect(await verdict('v0.6.0')).toBe('wait');
	// Eine Sicherheitslücke probiert kürzer. Die Frage danach kann jeder stellen, sie gibt sonst nichts frei.
	expect(await verdict('v0.6.0', '?urgent=1')).toBe('go');
	expect(await verdict('v0.6.0')).toBe('wait');
	await later(30);
	await says('eigen', { release: 'v0.6.0', healthy: false });
	expect(await verdict('v0.6.0')).toBe('wait');
	await says('eigen', { release: 'v0.6.0' });
	expect(await verdict('v0.6.0')).toBe('wait');
	await later(25);
	await sql`UPDATE cells SET heard_at = now() - interval '4 hours'`;
	expect(await verdict('v0.6.0')).toBe('wait');
	await says('eigen', { release: 'v0.6.0' });
	expect(await verdict('v0.6.0')).toBe('go');
	// Ein neues Release fängt von vorn an, das alte bleibt frei.
	await says('eigen', { release: 'v0.7.0', from: 'v0.6.0' });
	expect([await verdict('v0.6.0'), await verdict('v0.7.0')]).toEqual(['go', 'wait']);
	// Eine Zelle hält kein Release auf, das es bei uns noch gar nicht gab, und füllt uns nicht das Postfach.
	await says('acme', { release: 'v0.6.0', wentBack: { release: 'v0.8.0', error: 'no' } });
	expect((await sql`SELECT version FROM releases WHERE version = 'v0.8.0'`).length).toBe(0);
	expect(mails).toHaveLength(0);
	for (let i = 0; i < 20; i++) await says('acme', { release: 'v0.6.0', wentBack: { release: `v0.1.${i}`, error: 'no' } });
	expect(mails).toHaveLength(10);
	await sql`DELETE FROM release_failures`;
	await sql`DELETE FROM releases WHERE version LIKE 'v0.1.%'`;
	mails.length = 0;

	// Geht es bei einem Kunden zurück, hält es an, und wir hören es einmal.
	for (let i = 0; i < 2; i++) await says('beta', { release: 'v0.5.0', wentBack: { release: 'v0.6.0', error: 'Sign-in: did not start' } });
	expect(await verdict('v0.6.0')).toBe('stop');
	expect(mails).toHaveLength(1);
	expect(mails[0]!.text).toContain('Sign-in: did not start');
	expect((await call('hosting', 'PUT', 'releases/v0.6.0', { verdict: 'maybe' })).status).toBe(400);
	expect((await call('hosting', 'PUT', 'releases/v0.6.0', { verdict: 'go', why: 'only beta, its disk was full' })).body.verdict).toBe('go');
	expect(await verdict('v0.6.0')).toBe('go');
	await call('hosting', 'PUT', 'releases/v0.6.0', { verdict: 'auto' });
	expect(await verdict('v0.6.0')).toBe('stop');
	// Unter vielen hält einer nicht alle auf.
	await sql`INSERT INTO cells (name, company, contacts, token_hash, release) SELECT 'c' || n, 'c', '{}', 'c' || n, 'v0.6.0' FROM generate_series(1, 30) n`;
	expect(await verdict('v0.6.0')).toBe('go');
	const seen = (await call('hosting', 'GET', 'fleet')).body;
	expect(seen.cells[0]).toMatchObject({ name: 'eigen', early: true, release: 'v0.7.0', healthy: true, silent: false });
	expect(seen.releases).toMatchObject([{ version: 'v0.7.0', verdict: 'wait', cells: 1 }, { version: 'v0.6.0', verdict: 'go', cells: 31, wentBack: [{ cell: 'beta' }] }, { version: 'v0.5.0' }]);

	// Stündlich: wer verstummt, wer zurückbleibt, was hängen bleibt. Jedes einmal.
	await cell('gamma');
	await says('gamma', { release: 'v0.5.0' });
	await cell('delta');
	await says('delta', { release: 'v0.5.0', held: true });
	mails.length = 0;
	await sql`UPDATE cells SET heard_at = now() - interval '4 hours' WHERE name = 'acme'`;
	await sql`UPDATE releases SET passed_at = passed_at - interval '11 days', first_seen_at = first_seen_at - interval '11 days'`;
	// Geht die Post nicht raus, ist nichts gesagt: Die nächste Stunde sagt es.
	postDown = true;
	await fleet.watchFleet(day);
	expect(mails).toHaveLength(0);
	postDown = false;
	// Waren wir selbst weg, ist noch keine Zelle verstummt.
	await fleet.watchFleet(0);
	expect(mails.map((m) => m.text).join()).not.toMatch(/meldet sich nicht/);
	for (let i = 0; i < 2; i++) await fleet.watchFleet(day);
	const subjects = mails.map((m) => /^(\S+) .*(meldet sich nicht|zuletzt|seit über zehn Tagen|seit Tagen)/m.exec(m.text)?.[0] ?? m.text);
	expect(mails).toHaveLength(3);
	expect(subjects.join()).toMatch(/acme/);
	expect(mails.map((m) => m.text).join()).toMatch(/gamma/);
	expect(mails.map((m) => m.text).join()).not.toMatch(/delta|beta/);

	// Kommt sie wieder, sagt das eine Mail, und danach ist es wie vorher.
	mails.length = 0;
	for (let i = 0; i < 2; i++) await says('acme', {});
	expect(mails).toHaveLength(1);
	expect(mails[0]!.text).toMatch(/acme .*ist wieder da/);
});

run('ein Port, den eine App braucht, geht beim Anbieter von selbst auf', async () => {
	const token = 'the-key-of-the-cell-ports';
	const says = (ports: unknown) => call('cell', 'PUT', 'ports', { ports } as object, token);
	const work = async () => (await call('hosting', 'GET', 'work')).body.cells.filter((c: { name: string }) => c.name === 'ports');
	await call('hosting', 'PUT', 'cells/ports', { company: 'Ports GmbH', contacts: ['p@ports.example'], token });
	expect(await work()).toEqual([]);
	for (const wrong of [undefined, ['25565'], ['0/tcp'], ['70000/udp'], ['1-9/tcp'], [22]]) expect((await says(wrong)).status).toBe(400);
	expect(await says(['5060/udp', '25565/tcp', '5060/udp'])).toEqual({ status: 200, body: { open: [] } });
	expect(await work()).toEqual([{ name: 'ports', machines: [], ports: ['25565/tcp', '5060/udp'] }]);

	// Geht es nicht, erfahren wir es einmal, und der nächste Versuch wartet.
	mails.length = 0;
	const problem = { ports: ['25565/tcp', '5060/udp'], problem: 'Zu viele Regeln.' };
	for (let i = 0; i < 2; i++) await call('hosting', 'PUT', 'ports/ports', problem);
	expect(mails).toHaveLength(1);
	expect(mails[0]!.text).toMatch(/25565\/tcp, 5060\/udp[^]*Zu viele Regeln/);
	expect(await work()).toEqual([]);
	await sql`UPDATE cells SET ports_at = now() - interval '11 minutes' WHERE name = 'ports'`;
	expect(await work()).toHaveLength(1);

	// Während provision arbeitet, kommt einer dazu: Der ist noch offen.
	await says(['25565/tcp', '5060/udp', '9000/tcp']);
	expect((await call('hosting', 'PUT', 'ports/ports', { ports: ['25565/tcp', '5060/udp'], open: ['25565/tcp', '5060/udp'] })).status).toBe(200);
	expect((await says(['25565/tcp', '5060/udp', '9000/tcp'])).body).toEqual({ open: ['25565/tcp', '5060/udp'] });
	expect(await work()).toHaveLength(1);
	// Einen, den provision nie öffnet, versucht es nicht wieder.
	await call('hosting', 'PUT', 'ports/ports', { ports: ['25565/tcp', '5060/udp', '9000/tcp'], open: ['25565/tcp', '5060/udp'] });
	expect(await work()).toEqual([]);
	await says([]);
	expect(await work()).toMatchObject([{ ports: [] }]);
	expect((await call('hosting', 'PUT', 'ports/nobody', { ports: [], open: [] })).status).toBe(404);
	await call('hosting', 'DELETE', 'cells/ports');
	expect(await work()).toEqual([]);
});
