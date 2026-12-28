/**
 * Englische Fassung einer Seite, ohne eine zweite Seite zu pflegen: Die Quellen bleiben deutsch,
 * die englischen Texte liegen daneben (files.ts). `EIGEN_LANG=en astro build` setzt sie beim Laden
 * jeder Datei ein und baut dieselben Seiten unter /en. `astro build` allein ändert nichts.
 */
import type { AstroIntegration } from 'astro';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, sep } from 'node:path';
import { findTexts, needsWords, readSame, readWords, wordFile } from './files';
import { anchors, paths } from './paths';

const english = process.env.EIGEN_LANG === 'en';

const PATH = new RegExp(`(["'\`}])(${Object.keys(paths).join('|')})(?=["'\`#?])`, 'g');
const ANCHOR = new RegExp(`(#|\\bid=")(${Object.keys(anchors).join('|')})(?=["'\`])`, 'g');

/** Quelle mit englischen Texten und Adressen. */
export function translate(app: string, file: string, source: string) {
	const own = readWords(wordFile(app, file));
	const common = readWords(join(app, 'en/common.txt'));
	const same = readSame(app);
	let out = '';
	let at = 0;
	for (const text of findTexts(source, file)) {
		const word = own.get(text.key) ?? common.get(text.key);
		if (!word || word === '?') {
			if (!needsWords(text) || same.has(text.key)) continue;
			throw new Error(`Englisch fehlt in ${wordFile(app, file)}: „${text.key}“. Ergänzen mit bun run words.`);
		}
		if (text.quote && text.quote !== '`' && new RegExp(`(?<!\\\\)${text.quote}`).test(word))
			throw new Error(`${wordFile(app, file)}: ${text.quote} in „${word}“ beendet die Zeichenkette, bitte ’ oder “ ” nehmen.`);
		out += source.slice(at, text.start) + (word === '-' ? '' : word);
		at = text.end;
	}
	return (out + source.slice(at)).replace(PATH, (_, before, path) => before + paths[path]).replace(ANCHOR, (_, before, anchor) => before + anchors[anchor]);
}

/**
 * @param routes Seiten unter /en: Adresse → Datei in src/pages.
 */
export default function words(routes: Record<string, string>): AstroIntegration {
	return {
		name: '@eigen/words',
		hooks: {
			'astro:config:setup'({ config, injectRoute, updateConfig }) {
				updateConfig({ vite: { define: { 'import.meta.env.EIGEN_LANG': JSON.stringify(english ? 'en' : 'de') } } });
				if (!english) return;
				const root = fileURLToPath(config.root);
				// Quellen der eigenen App und der Website (die Entwicklerseite bettet deren Seiten ein).
				const apps = [...new Set([root, join(root, '../website/')])];
				for (const [pattern, page] of Object.entries(routes)) injectRoute({ pattern, entrypoint: join(root, 'src/pages', page) });
				updateConfig({
					outDir: new URL('./dist-en/', config.root) as unknown as string,
					vite: {
						plugins: [
							{
								name: '@eigen/words',
								enforce: 'pre',
								load(id) {
									const app = apps.find((a) => id.startsWith(join(a, 'src') + sep));
									if (!app || !/\.(astro|tsx?)$/.test(id)) return;
									this.addWatchFile(id);
									return translate(app, id, readFileSync(id, 'utf8'));
								},
							},
						],
					},
				});
			},
		},
	};
}
