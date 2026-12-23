/** Auslieferung der Seiten: Was viele Adressen für dieselbe Datei kosten, und dass keine aus dem Ordner führt. */
import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { staticFiles } from '../src/static';

const dir = mkdtempSync(join(tmpdir(), 'static-'));
mkdirSync(join(dir, 'website'));
writeFileSync(join(dir, 'geheim.html'), 'nicht für draußen');
writeFileSync(join(dir, 'website', 'index.html'), '<p>Start</p>'.repeat(200));
writeFileSync(join(dir, 'website', '404.html'), 'Nicht da');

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
