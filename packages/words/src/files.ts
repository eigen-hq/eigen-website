/**
 * Wortdateien: apps/<app>/en/<Pfad der Quelle>.txt, dazu common.txt (Wörter, die in mehreren
 * Dateien stehen) und same.txt (auf Englisch gleich: Namen und Ähnliches, eine Zeile je Wort).
 *
 *     Deutscher Text, wie er in der Quelle steht
 *       English text, two spaces in front
 *
 * „?“ steht für: noch nicht übersetzt. „-“ steht für: auf Englisch entfällt das Stück.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { findTexts, type Text } from './texts';

export type Words = Map<string, string>;

export function readWords(file: string): Words {
	const words: Words = new Map();
	if (!existsSync(file)) return words;
	let german = '';
	for (const line of readFileSync(file, 'utf8').split('\n')) {
		if (!line.trim()) continue;
		if (!line.startsWith('  ')) german = line.trim();
		else if (words.has(german)) throw new Error(`${file}: „${german}“ steht doppelt da`);
		else words.set(german, line.trim());
	}
	return words;
}

export const printWords = (words: Words) => [...words].map(([german, english]) => `${german}\n  ${english}\n`).join('\n');

export const readSame = (app: string) =>
	new Set(existsSync(join(app, 'en/same.txt')) ? readFileSync(join(app, 'en/same.txt'), 'utf8').split('\n').filter(Boolean) : []);

export const wordFile = (app: string, source: string) => join(app, 'en', `${relative(join(app, 'src'), source)}.txt`);

/** Alle Dateien unter einem Ordner. */
export function walk(dir: string): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir)
		.sort()
		.flatMap((name) => {
			const path = join(dir, name);
			return statSync(path).isDirectory() ? walk(path) : [path];
		});
}

export const sources = (app: string) => walk(join(app, 'src')).filter((f) => /\.(astro|tsx?)$/.test(f));

/**
 * Fehlt die Übersetzung? Zwischen Tags steht immer Text. Zeichenketten im Code können auch
 * Technik sein: Als Text zählt, was wie ein Satz oder ein Wort aussieht oder Umlaute hat.
 */
export const needsWords = (text: Text) =>
	text.kind !== 'code' &&
	(text.kind === 'text' || /\d €/.test(text.key) || /[äöüßÄÖÜ„“]/.test(text.key) || /^\p{Lu}[\p{L}\p{N} ,.’:;!?–%€/&*…()-]*$/u.test(text.key.replace(/\$\{[^}]*\}/g, 'X')));

export { findTexts, type Text };
