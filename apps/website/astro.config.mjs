// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	// Domain für kanonische Adressen, Sitemap und Link-Vorschauen (Base.astro, sitemap.xml.ts).
	site: 'https://eigen-platform.com',
	// Fester Port: Website 4321, Entwickler-Seite (apps/developers) 4320.
	server: { port: 4321 },
	devToolbar: { enabled: false },
	// Seiten beim Überfahren eines Links vorladen → Seitenwechsel startet sofort.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// Alte Adressen: Vergleiche kommen später als Artikel in den Blog (Über uns, vorerst ausgeblendet),
	// Fragen stehen in der FAQ.
	redirects: { '/vergleiche': '/ueber-uns', '/warum-eigen': '/faq', '/ratgeber': '/faq', '/hilfe': '/faq', '/mehr': '/faq' },
});
