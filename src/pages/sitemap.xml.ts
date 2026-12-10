import type { APIRoute } from 'astro';
import { indexedPaths } from '../data/pages';

/** Sitemap: Home und jede Seite mit eigenem Inhalt (pages.ts), ohne Platzhalter und Konto. */
export const GET: APIRoute = ({ site }) => {
	const urls = indexedPaths.map((path) => `\t<url><loc>${new URL(path, site).href}</loc></url>`).join('\n');
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' },
	});
};
