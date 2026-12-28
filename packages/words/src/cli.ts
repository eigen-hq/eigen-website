/**
 * Hält die englischen Wortdateien am Stand der deutschen Quellen.
 *
 *     bun run words          fehlende Texte mit „?“ eintragen, überholte entfernen
 *     bun run words --check  nur prüfen (läuft in bun run check mit)
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { findTexts, needsWords, printWords, readSame, readWords, sources, walk, wordFile, type Words } from './files';
import { readFileSync } from 'node:fs';

const check = process.argv.includes('--check');
const root = join(import.meta.dir, '../../..');
const problems: string[] = [];

for (const name of ['website', 'developers']) {
	const app = join(root, 'apps', name);
	const common = readWords(join(app, 'en/common.txt'));
	const same = readSame(app);
	const seen = new Set<string>();
	const files = new Set<string>();
	const save = (file: string, before: Words, after: Words) => {
		if (printWords(before) === printWords(after)) return;
		if (!after.size) return rmSync(file, { force: true });
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, printWords(after));
	};

	for (const source of sources(app)) {
		const file = wordFile(app, source);
		const words = readWords(file);
		const next: Words = new Map();
		files.add(file);
		for (const text of findTexts(readFileSync(source, 'utf8'), source)) {
			seen.add(text.key);
			const word = words.get(text.key);
			if (word) next.set(text.key, word);
			else if (!common.has(text.key) && !same.has(text.key) && needsWords(text)) next.set(text.key, '?');
			if (next.get(text.key) === '?') problems.push(`${relative(root, file)}: Englisch fehlt für „${text.key}“`);
		}
		for (const key of words.keys()) if (!next.has(key)) problems.push(`${relative(root, file)}: steht nicht mehr in der Quelle: „${key}“`);
		if (!check) save(file, words, next);
	}

	for (const key of [...common.keys(), ...same]) if (!seen.has(key)) problems.push(`apps/${name}/en, common.txt oder same.txt: steht in keiner Quelle: „${key}“`);
	for (const file of walk(join(app, 'en')))
		if (!files.has(file) && !/\/(common|same)\.txt$/.test(file)) problems.push(`${relative(root, file)}: die Quelle dazu gibt es nicht mehr`);
}

const list = [...new Set(problems)];
if (list.length) console.log(list.join('\n'));
if (check && list.length) {
	console.error(`\n${list.length} Texte ohne gültiges Englisch. bun run words trägt sie mit „?“ ein.`);
	process.exit(1);
}
