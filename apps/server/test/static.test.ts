/** Auslieferung der Seiten: Was viele Adressen für dieselbe Datei kosten, und dass keine aus dem Ordner führt. */
import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { languageOf } from '../src/language';
import { staticFiles } from '../src/static';

const dir = mkdtempSync(join(tmpdir(), 'static-'));
mkdirSync(join(dir, 'website'));
mkdirSync(join(dir, 'developers'));
writeFileSync(join(dir, 'developers', 'index.html'), 'Developer');
writeFileSync(join(dir, 'website', 'preise.html'), 'Preise');
writeFileSync(join(dir, 'website', 'llms.txt'), 'Website');
writeFileSync(join(dir, 'geheim.html'), 'nicht für draußen');
writeFileSync(join(dir, 'website', 'index.html'), '<p>Start</p>'.repeat(200));

test('eine Datei liegt einmal im Speicher, wie ihre Adresse auch geschrieben ist', async () => {
	const zip = Bun.gzipSync;
	let zipped = 0;
	Bun.gzipSync = ((...args: Parameters<typeof zip>) => (zipped++, zip(...args))) as typeof zip;
	try {
		const serve = staticFiles(join(dir, 'website'));
		for (let i = 0; i < 50; i++) {
			const res = await serve(new Request('https://eigen.test/'), `/x${i}%2F..%2Findex.html`);
			expect(res.status).toBe(200);
		}
		expect(zipped).toBe(1);
		for (const path of ['/..%2Fgeheim.html', '/%2e%2e%2fgeheim', '/x%2F..%2F..%2Fgeheim.html', '/%00', '/%'])
			expect((await serve(new Request('https://eigen.test/'), path)).status).toBe(404);
	} finally {
		Bun.gzipSync = zip;
	}
});

test('Seiten der Website, auf der Developer-Domain aufgerufen, führen dauerhaft zur Website', async () => {
	const serve = staticFiles(join(dir, 'developers'), { root: join(dir, 'website'), url: 'https://eigen.test' });
	const get = (path: string) => serve(new Request(`https://developer.eigen.test${path}`), new URL(`https://developer.eigen.test${path}`).pathname);
	const moved = await get('/preise?plan=pro');
	expect(moved.status).toBe(301);
	expect(moved.headers.get('Location')).toBe('https://eigen.test/preise?plan=pro');
	// Eigene Seiten bleiben, was es nirgends gibt oder keine Seite ist, bleibt 404.
	expect((await get('/')).status).toBe(200);
	for (const path of ['/gibt-es-nicht', '/llms.txt']) expect((await get(path)).status).toBe(404);
	// Das Ziel liegt immer auf der Website, auch bei Adressen mit zwei Schrägstrichen.
	const twice = await serve(new Request('https://developer.eigen.test/'), '//preise');
	if (twice.status === 301) expect(new URL(twice.headers.get('Location')!).host).toBe('eigen.test');
	// Falsch eingestellt (Adresse der Website zeigt hierher): 404 statt einer Schleife.
	const loop = staticFiles(join(dir, 'developers'), { root: join(dir, 'website'), url: 'https://developer.eigen.test' });
	expect((await loop(new Request('https://developer.eigen.test/preise'), '/preise')).status).toBe(404);
	// Die Website selbst leitet nicht weiter.
	expect((await staticFiles(join(dir, 'website'))(new Request('https://eigen.test/'), '/weg')).status).toBe(404);
});

test('die Sprache kommt aus dem Browser, Englisch für alle, die kein Deutsch lesen', () => {
	const of = (header?: string) => languageOf(new Request('https://eigen.test/', { headers: header ? { 'Accept-Language': header } : {} }));
	expect([of(), of('de-DE,de;q=0.9,en;q=0.8'), of('en-US,en;q=0.9,de;q=0.8'), of('fr-FR,fr;q=0.9'), of('fr,en;q=0.5,de;q=0.7')]).toEqual(['de', 'de', 'en', 'en', 'de']);
});
