import type { APIRoute } from 'astro';

/** Sitemap: vorerst eine Seite. */
export const GET: APIRoute = ({ site }) =>
	new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\t<url><loc>${new URL('/', site).href}</loc></url>\n\t<url><loc>${new URL('/en', site).href}</loc></url>\n</urlset>\n`,
		{ headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
	);
