/**
 * Findet die Texte, die Menschen lesen, in einer Quelldatei (.astro, .ts, .tsx): Text zwischen Tags,
 * Attribute und Zeichenketten im Code. Kein voller Parser, nur so viel, dass Kommentare, Regex,
 * Styles und verschachtelte Ausdrücke nicht stören.
 *
 * Ein Text ist, was am Stück übersetzt wird: im Markup bis zum nächsten Tag mit Attributen oder
 * Block, einfache Auszeichnung (<strong>, <em>, <br />) und {werte} bleiben darin. In
 * Vorlagen über mehrere Zeilen (llms.txt) ist jede Zeile einer.
 */
export interface Text {
	start: number;
	end: number;
	/** Wie er in der Wortdatei steht: Leerraum zu einem Leerzeichen zusammengefasst. */
	key: string;
	/** Zwischen Tags oder in einer Zeichenkette mit diesem Anführungszeichen. */
	quote: '' | "'" | '"' | '`';
	/** Zwischen Tags sicher Text, eine Zeichenkette vielleicht, oder dem Aussehen nach Code. */
	kind: 'text' | 'maybe' | 'code';
}

const INLINE = /^<\/?(strong|em|b|i|s|br)\s*\/?>/;
const VALUE = /^\{(?:'\s*'|"\s*"|[\w$.]+(?:\([\w$., ]*\))?)\}/;
const PRICE = /\d €/;
const LETTERS = /\p{L}{2}/u;
/** Attribute, in denen nie Text steht. */
const CODE_ATTRIBUTE = /^(class|class:list|style|id|for|d|src|srcset|href|sizes|viewBox|points|transform|fill|stroke.*|type|name|role|rel|target|media|property|http-equiv|as|slot|icon|size|variant|mode|autocomplete|inputmode|enterkeyhint|decoding|loading|fetchpriority|format|action|method|tabindex|lang|charset|xmlns|filter|mask|clip-path|x|y|width|height|begin|dur|values|keyTimes|keySplines|data-(?!title|label|text|hint|doc|done|shuffle).*|aria-(?!label$|description$|roledescription$|valuetext$).*)$/;

export const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Sieht eine Zeichenkette aus wie Text? Lieber einer zu viel: Was keiner ist, steht in same.txt. */
function looksLikeText(s: string) {
	const plain = s.replace(/\$\{[^}]*\}/g, ' ').trim();
	if (PRICE.test(plain)) return true;
	if (!LETTERS.test(plain)) return false;
	if (/[äöüßÄÖÜ„“]/.test(plain)) return true;
	if (/^\[?\p{Ll}{2,} \$\{/u.test(s)) return true;
	if (/^(https?:|mailto:|data:|\.{0,2}\/|#(?![# ])|@|--|\[|\.[a-z]|astro:)/.test(plain)) return false;
	if (/^[\w$-]+$/.test(plain)) return /^\p{Lu}\p{Ll}+$/u.test(plain);
	return /\s|[.!?]$/.test(plain) || /^\p{Lu}/u.test(plain);
}

export function findTexts(source: string, file: string): Text[] {
	const found: Text[] = [];
	const jsx = !file.endsWith('.ts');
	const s = source;

	const add = (start: number, end: number, quote: Text['quote'], kind: Text['kind']) => {
		while (start < end && /\s/.test(s[start]!)) start++;
		while (end > start && /\s/.test(s[end - 1]!)) end--;
		if (end > start) found.push({ start, end, key: normalize(s.slice(start, end)), quote, kind });
	};

	/** Zeichenkette ab dem Anführungszeichen, zurück kommt die Stelle dahinter. */
	const string = (i: number, take: boolean) => {
		const quote = s[i] as "'" | '"';
		let j = i + 1;
		while (j < s.length && s[j] !== quote) j += s[j] === '\\' ? 2 : 1;
		if (take) add(i + 1, j, quote, looksLikeText(s.slice(i + 1, j)) ? 'maybe' : 'code');
		return j + 1;
	};

	const column = (start: number, end: number) => looksLikeText(s.slice(start, end)) && add(start, end, '`', 'maybe');

	const literal = (i: number) => {
		let j = i + 1;
		let line = j;
		let holes: [number, number][] = [];
		const flush = (end: number) => {
			if (looksLikeText(s.slice(line, end))) {
				// Ausgerichtete Spalten (cell.yaml, Kommentar rechts) bleiben ausgerichtet: jede für sich.
				let from = line;
				for (const gap of s.slice(line, end).matchAll(/(?<=\S) {2,}(?=\S)/g)) {
					column(from, line + gap.index);
					from = line + gap.index + gap[0].length;
				}
				column(from, end);
			} else for (const [from, to] of holes) code(from, to);
			holes = [];
		};
		while (j < s.length && s[j] !== '`') {
			if (s[j] === '\\') j += 2;
			else if (s[j] === '$' && s[j + 1] === '{') {
				const before = found.length;
				const end = code(j + 2);
				found.length = before;
				holes.push([j + 2, end - 1]);
				j = end;
			} else if (s[j] === '\n') {
				flush(j);
				line = ++j;
			} else j++;
		}
		flush(j);
		return j + 1;
	};

	/** Code bis zur schließenden Klammer (oder bis limit). */
	function code(i: number, limit = s.length): number {
		let depth = 0;
		let last = '{';
		while (i < limit) {
			const c = s[i]!;
			if (/\s/.test(c)) {
				i++;
				continue;
			}
			if (c === '/' && s[i + 1] === '/') {
				i = s.indexOf('\n', i);
				if (i < 0) return limit;
				continue;
			}
			if (c === '/' && s[i + 1] === '*') {
				i = s.indexOf('*/', i) + 2;
				continue;
			}
			if (c === "'" || c === '"') {
				const start = i;
				// Module und Vergleichswerte im Import sind nie Text.
				const importing = /(?:from|import)\s*\(?\s*$/.test(s.slice(Math.max(0, i - 12), i));
				i = string(i, !importing);
				last = s[start]!;
				continue;
			}
			if (c === '`') {
				i = literal(i);
				last = c;
				continue;
			}
			const before = /[\w$)\]'"`]/.test(last) && !/\b(return|default|case)\s*$/.test(s.slice(Math.max(0, i - 10), i));
			if (c === '/' && !before) {
				let inClass = false;
				i++;
				while (i < limit && (inClass || s[i] !== '/')) {
					if (s[i] === '\\') i++;
					else if (s[i] === '[') inClass = true;
					else if (s[i] === ']') inClass = false;
					i++;
				}
				i++;
				last = ')';
				continue;
			}
			if (jsx && c === '<' && !before && /[A-Za-z>]/.test(s[i + 1] ?? '')) {
				i = element(i);
				last = ')';
				continue;
			}
			if (c === '{') depth++;
			if (c === '}' && depth-- === 0) return i + 1;
			last = c;
			i++;
		}
		return limit;
	}

	/** Element ab „<“ mit allem darin. */
	function element(i: number): number {
		const name = /^<([\w.:-]*)/.exec(s.slice(i, i + 60))![1]!;
		i += 1 + name.length;
		while (i < s.length) {
			if (/\s/.test(s[i]!)) i++;
			else if (s.startsWith('/>', i)) return i + 2;
			else if (s[i] === '>') {
				i++;
				break;
			} else if (s[i] === '{') i = code(i + 1);
			else {
				const attribute = /^[^\s=/>]+/.exec(s.slice(i, i + 80))?.[0] ?? s[i]!;
				i += attribute.length;
				if (s[i] !== '=') continue;
				i++;
				const isText = !CODE_ATTRIBUTE.test(attribute);
				if (s[i] === '"' || s[i] === "'") i = string(i, isText);
				else if (s[i] === '`') i = literal(i);
				else if (s[i] === '{') {
					const before = found.length;
					i = code(i + 1);
					if (/^(class|class:list|style|d|viewBox)$/.test(attribute)) found.length = before;
				}
			}
		}
		if (/^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/.test(name)) return i;
		if (name === 'style') return s.indexOf('</style>', i) + 8;
		if (name === 'script') {
			const end = s.indexOf('</script>', i);
			code(i, end);
			return end + 9;
		}
		return children(i);
	}

	/** Inhalt eines Elements bis zu seinem Ende. */
	function children(i: number): number {
		let run = i;
		let depth = 0;
		const flush = () => {
			// Reine Tags und Werte sind kein Text.
			const plain = s.slice(run, i).replace(/<[^>]*>|\{[^}]*\}|&\w+;/g, ' ');
			if (LETTERS.test(plain) || PRICE.test(plain)) add(run, i, '', 'text');
		};
		while (i < s.length) {
			const inline = s[i] === '<' ? INLINE.exec(s.slice(i, i + 20)) : s[i] === '{' ? VALUE.exec(s.slice(i, i + 80)) : null;
			const closing = inline?.[0].startsWith('</');
			// Ein schließendes Tag ohne offenes im Text gehört zum Element drumherum.
			if (inline && !(closing && depth === 0)) {
				if (inline[1] && inline[1] !== 'br') depth += closing ? -1 : 1;
				i += inline[0].length;
				continue;
			}
			if (s[i] === '<') {
				flush();
				depth = 0;
				if (s.startsWith('<!--', i)) i = s.indexOf('-->', i) + 3;
				else if (/^<!doctype/i.test(s.slice(i, i + 10))) i = s.indexOf('>', i) + 1;
				else if (s[i + 1] === '/') return s.indexOf('>', i) + 1;
				else i = element(i);
				run = i;
			} else if (s[i] === '{') {
				flush();
				i = code(i + 1);
				run = i;
			} else i++;
		}
		flush();
		return i;
	}

	if (!file.endsWith('.astro')) code(0);
	else {
		let i = 0;
		const front = /^\s*---\r?\n/.exec(s);
		if (front) {
			const end = s.indexOf('\n---', front[0].length - 1);
			code(front[0].length, end);
			i = end + 4;
		}
		while (i < s.length) i = children(i);
	}
	return found.sort((a, b) => a.start - b.start);
}
