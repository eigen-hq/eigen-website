// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	devToolbar: { enabled: false },
	// Seiten beim Überfahren eines Links vorladen → Seitenwechsel startet sofort.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// Alte Adressen: Vergleiche ist jetzt ein Kapitel von Mehr.
	redirects: { '/vergleiche': '/mehr', '/warum-eigen': '/mehr', '/ratgeber': '/mehr', '/hilfe': '/mehr' },
});
