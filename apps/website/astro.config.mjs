// @ts-check
import { defineConfig } from 'astro/config';
import words from '@eigen/words';

// https://astro.build/config
export default defineConfig({
	// Domain für kanonische Adressen, Sitemap und Link-Vorschauen (Base.astro, sitemap.xml.ts).
	site: 'https://eigen-platform.com',
	// Fester Port: Website 4321, Entwickler-Seite (apps/developers) 4320.
	server: { port: 4321 },
	devToolbar: { enabled: false },
	// Englische Fassung: `EIGEN_LANG=en astro dev` bzw. build (packages/words). Adressen: packages/words/src/paths.ts.
	integrations: [
		words({
			'/en': 'index.astro',
			'/en/product': 'produkt.astro',
			'/en/pricing': 'preise.astro',
			'/en/faq': 'faq.astro',
			'/en/legal': 'rechtliches.astro',
			'/en/about': 'ueber-uns.astro',
			'/en/signin': 'signin.astro',
			'/en/signup': 'signup.astro',
			'/en/waitlist': 'warteliste.astro',
			'/en/llms.txt': 'llms.txt.ts',
		}),
	],
	// Seiten beim Überfahren eines Links vorladen → Seitenwechsel startet sofort.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// Alte Adressen: Vergleiche kommen später als Artikel in den Blog (Über uns, vorerst ausgeblendet),
	// Fragen stehen in der FAQ.
	redirects: { '/vergleiche': '/ueber-uns', '/warum-eigen': '/faq', '/ratgeber': '/faq', '/hilfe': '/faq', '/mehr': '/faq' },
});
