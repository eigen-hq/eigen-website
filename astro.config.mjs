// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	// Domain für kanonische Adressen, Sitemap und Link-Vorschauen (Base.astro, sitemap.xml.ts).
	site: 'https://eigen-platform.com',
	devToolbar: { enabled: false },
	// Seiten beim Überfahren eines Links vorladen → Seitenwechsel startet sofort.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// Alte Adressen: Vergleiche sind jetzt Artikel im Blog (Über uns), Fragen stehen in der FAQ.
	redirects: { '/vergleiche': '/ueber-uns#blog', '/warum-eigen': '/faq', '/ratgeber': '/faq', '/hilfe': '/faq', '/mehr': '/faq' },
});
