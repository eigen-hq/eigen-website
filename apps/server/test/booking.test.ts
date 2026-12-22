/**
 * Der ganze Weg eines dazugebuchten Rechners, von der Console bis zum Ende der Kosten, gegen eine
 * leere Postgres und einen Mailserver, der nur mitliest:
 *   TEST_DATABASE_URL=postgres://… bun test
 */
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createServer } from 'node:net';

const databaseUrl = process.env.TEST_DATABASE_URL;
const run = databaseUrl ? test : test.skip;
const mails: { to: string; text: string }[] = [];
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
			} else if (/^EHLO|^HELO|^MAIL|^RSET/i.test(line)) socket.write('250 ok\r\n');
			else if (/^RCPT/i.test(line)) { to = /<(.*)>/.exec(line)?.[1] ?? ''; socket.write('250 ok\r\n'); }
			else if (/^DATA/i.test(line)) { data = true; socket.write('354 go\r\n'); }
			else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
		}
	});
});

let cells: typeof import('../src/cells');
let pages: typeof import('../src/booking');
let sql: Bun.SQL;
const base = 'https://eigen.test';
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
	sql = await (await import('../src/db')).database();
	await sql`TRUNCATE cells, bookings, booking_links, machines`;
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
	expect((await page(`/buchen?b=${b}`)).text).toContain('Dieser Rechner passt.');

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
	expect((await page(`/buchen?b=${b}`)).text).toContain('Der Rechner ist da');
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
	expect((await page(`/buchen?b=${b}`)).text).toContain('Die Zelle bucht selbst');
	await page('/buchen', { b, email: 'anna@acme.example', size: 'm' });
	expect((await page(link().pathname + link().search)).text).toContain('Budget verbindlich festlegen');
	expect((await book('request-1')).status).toBe(409);
	await page('/buchen/bestellen', { b, t: link().searchParams.get('t')! });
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
	expect(mails.at(-1)!.text).toContain('dazugebucht');

	expect((await call('cell', 'DELETE', 'budget')).status).toBe(200);
	expect((await call('cell', 'GET', 'machines')).body.budget).toBeUndefined();
	expect((await page(`/buchen?b=${b}`)).text).toContain('Kein Budget mehr');
	expect((await call('hosting', 'DELETE', 'cells/acme')).status).toBe(200);
	expect((await call('cell', 'GET', 'machines')).status).toBe(401);
	await cells.pruneBookings();
});
