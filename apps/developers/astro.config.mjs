// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Seite für Entwickler (developers.eigen-platform.com). Teilt Marke und Icons mit der Website
// über packages/brand; eigenes Layout, immer dunkel.
export default defineConfig({
	site: 'https://developers.eigen-platform.com',
	// Neben der Website (4321) lokal auf 4320, damit beide zugleich laufen.
	server: { port: 4320 },
	devToolbar: { enabled: false },
	// React nur für einzelne Bausteine aus React Bits (src/components/react), als Inseln.
	integrations: [react()],
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
