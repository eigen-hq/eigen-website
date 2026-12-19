import type { APIRoute } from 'astro';
import { indexedPaths, updated } from '../data/pages';

/** Sitemap: Home und jede Seite mit eigenem Inhalt (pages.ts), ohne Platzhalter und Konto.
 *  lastmod aus pages.ts (updated), nur wo ein Datum gepflegt ist. */
export const GET: APIRoute = ({ site }) => {
	const urls = indexedPaths
		.map((path) => {
			const lastmod = updated[path] ? `<lastmod>${updated[path]}</lastmod>` : '';
			return `\t<url><loc>${new URL(path, site).href}</loc>${lastmod}</url>`;
		})
		.join('\n');
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' },
	});
};
