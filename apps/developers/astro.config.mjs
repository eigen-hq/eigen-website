// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import words from '@eigen/words';

// Seite für Entwickler (developer.eigen-platform.com). Teilt Marke und Icons mit der Website
// über packages/brand; eigenes Layout, immer dunkel.
export default defineConfig({
	site: 'https://developer.eigen-platform.com',
	// Neben der Website (4321) lokal auf 4320, damit beide zugleich laufen.
	server: { port: 4320 },
	devToolbar: { enabled: false },
	// React nur für einzelne Bausteine aus React Bits (src/components/react), als Inseln.
	integrations: [react(), words({ '/en': 'index.astro', '/en/llms.txt': 'llms.txt.ts' })],
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// Eingebettete Website-Panels (Warteliste, Kontakt) rufen die API über die Adresse der Website
	// auf statt relativ (apps/website/src/data/api.ts).
	vite: { define: { 'import.meta.env.EIGEN_SITE': JSON.stringify('developers') } },
});
