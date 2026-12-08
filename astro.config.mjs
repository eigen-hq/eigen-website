// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	devToolbar: { enabled: false },
	// Seiten beim Überfahren eines Links vorladen → Seitenwechsel startet sofort.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// Alte Adressen: Vergleiche ist jetzt ein Kapitel der Hilfe.
	redirects: { '/vergleiche': '/hilfe', '/warum-eigen': '/hilfe', '/ratgeber': '/hilfe' },
});
