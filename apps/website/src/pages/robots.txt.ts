import type { APIRoute } from 'astro';

/** Alles darf gelesen werden; Seiten ohne Index (Konto, Platzhalter) tragen noindex im Kopf –
 *  hier gesperrt, sähen Suchmaschinen das nie. */
export const GET: APIRoute = ({ site }) =>
	new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
