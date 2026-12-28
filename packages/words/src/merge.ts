/**
 * Nach dem englischen Bau: dist-en/en und seine Bausteine (_astro, mit Hash im Namen) kommen zur
 * deutschen Seite in dist. Alles andere in dist-en ist dort schon da. Aufruf im Ordner der App.
 */
import { cpSync, rmSync } from 'node:fs';

for (const part of ['en', '_astro']) cpSync(`dist-en/${part}`, `dist/${part}`, { recursive: true });
rmSync('dist-en', { recursive: true });
