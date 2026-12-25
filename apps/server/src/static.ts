/**
 * Statische Auslieferung, wie vorher Caddy (Caddyfile): Ordner /srv/<SITE>, Adressen ohne
 * Schrägstrich am Ende (/produkt → produkt.html oder produkt/index.html), /_astro/* mit Hash im
 * Namen dauerhaft im Cache, Text komprimiert (gzip, einmal je Datei im Speicher, die Dateien
 * ändern sich im laufenden Image nie).
 */
import { join, normalize } from 'node:path';
import { notFound } from './page';

const compressible = /^(text\/|application\/(javascript|json|xml|manifest\+json)|image\/svg\+xml)/;

interface Entry {
	file: Bun.BunFile;
	type: string;
	etag: string;
	gzip?: Uint8Array;
}

/** Dateien eines Ordners nach Adresse, gemerkt im Speicher. */
function finder(root: string) {
	const cache = new Map<string, Entry | null>();

	return async function find(path: string): Promise<Entry | null> {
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
	};
}

/**
 * sibling: die andere Seite der Marke, mit Ordner und Adresse. Fehlt hier eine Seite, die es dort gibt,
 * geht es dauerhaft dorthin (developer.eigen-platform.com/preise → eigen-platform.com/preise): Die
 * Developer-Seite bettet Seiten der Website ein, und Google probiert deren Pfade auch auf ihrer Domain.
 */
export function staticFiles(root: string, sibling?: { root: string; url: string }) {
	const find = finder(root);
	const findThere = sibling && finder(sibling.root);

	return async function serve(req: Request, path: string): Promise<Response> {
		const entry = await find(path);
		if (!entry) {
			const there = await findThere?.(path);
			const from = new URL(req.url);
			// Zeigt die Adresse aus Versehen hierher (PUBLIC_URL), bleibt es bei 404 statt im Kreis zu leiten.
			if (sibling && there?.type.startsWith('text/html') && new URL(sibling.url).host !== from.host) {
				const target = new URL(sibling.url);
				target.pathname = path;
				target.search = from.search;
				return new Response(null, { status: 301, headers: { Location: target.href, 'Cache-Control': 'no-cache' } });
			}
			return notFound(req);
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
