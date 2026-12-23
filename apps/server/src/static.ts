/**
 * Statische Auslieferung, wie vorher Caddy (Caddyfile): Ordner /srv/<SITE>, Adressen ohne
 * Schrägstrich am Ende (/produkt → produkt.html oder produkt/index.html), /_astro/* mit Hash im
 * Namen dauerhaft im Cache, Text komprimiert (gzip, einmal je Datei im Speicher, die Dateien
 * ändern sich im laufenden Image nie).
 */
import { join, normalize } from 'node:path';

const compressible = /^(text\/|application\/(javascript|json|xml|manifest\+json)|image\/svg\+xml)/;

interface Entry {
	file: Bun.BunFile;
	type: string;
	etag: string;
	gzip?: Uint8Array;
}

export function staticFiles(root: string) {
	const cache = new Map<string, Entry | null>();

	async function find(path: string): Promise<Entry | null> {
		let decoded: string;
		try {
			decoded = decodeURIComponent(path);
		} catch {
			return null;
		}
		const clean = normalize(decoded).replace(/^(\.\.(\/|$))+/, '');
		if (clean.includes('\0') || clean.split('/').includes('..')) return null;
		// Gemerkt je Datei, nicht je Schreibweise der Adresse: Davon gibt es für jede beliebig viele.
		if (cache.has(clean)) return cache.get(clean)!;
		const candidates = clean.endsWith('/') ? [`${clean}index.html`] : [clean, `${clean}.html`, `${clean}/index.html`];
		let entry: Entry | null = null;
		for (const candidate of candidates) {
			const file = Bun.file(join(root, candidate));
			if (!(await file.exists())) continue;
			const stat = await file.stat();
			if (!stat.isFile()) continue;
			const type = file.type || 'application/octet-stream';
			entry = { file, type, etag: `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"` };
			if (compressible.test(type) && stat.size > 1024) entry.gzip = Bun.gzipSync(new Uint8Array(await file.arrayBuffer()));
			break;
		}
		// Nur Treffer und eine begrenzte Zahl Fehlschläge merken, damit Abfragen ins Leere den
		// Speicher nicht füllen.
		if (entry || cache.size < 5000) cache.set(clean, entry);
		return entry;
	}

	return async function serve(req: Request, path: string): Promise<Response> {
		const entry = await find(path);
		if (!entry) {
			const missing = await find('/404');
			return new Response(missing ? missing.file : 'Nicht gefunden', {
				status: 404,
				headers: { 'Content-Type': missing ? missing.type : 'text/plain; charset=utf-8' },
			});
		}
		const headers = new Headers({ 'Content-Type': entry.type, ETag: entry.etag, Vary: 'Accept-Encoding' });
		headers.set('Cache-Control', path.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'no-cache');
		if (req.headers.get('If-None-Match') === entry.etag) return new Response(null, { status: 304, headers });
		const gzip = entry.gzip && /\bgzip\b/.test(req.headers.get('Accept-Encoding') ?? '');
		if (gzip) headers.set('Content-Encoding', 'gzip');
		if (req.method === 'HEAD') return new Response(null, { headers });
		return new Response(gzip ? entry.gzip : entry.file, { headers });
	};
}
