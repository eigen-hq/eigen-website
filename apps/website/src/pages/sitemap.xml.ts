import type { APIRoute } from 'astro';
import { toEnglish } from '@eigen/words/paths';
import { indexedPaths, updated } from '../data/pages';

/** Sitemap: Home und jede Seite mit eigenem Inhalt (pages.ts), ohne Platzhalter und Konto,
 *  jede auf Deutsch und Englisch.
 *  lastmod aus pages.ts (updated), nur wo ein Datum gepflegt ist. */
export const GET: APIRoute = ({ site }) => {
	const urls = indexedPaths
		.map((path) => {
			const lastmod = updated[path] ? `<lastmod>${updated[path]}</lastmod>` : '';
			const [de, en] = [path, toEnglish(path)].map((p) => new URL(p, site).href);
			const links = `<xhtml:link rel="alternate" hreflang="de" href="${de}"/><xhtml:link rel="alternate" hreflang="en" href="${en}"/><xhtml:link rel="alternate" hreflang="x-default" href="${en}"/>`;
			return [de, en].map((loc) => `\t<url><loc>${loc}</loc>${lastmod}${links}</url>`).join('\n');
		})
		.join('\n');
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' },
	});
};
