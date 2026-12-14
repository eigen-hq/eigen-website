/**
 * Kleine Syntax-Färbung für die Code-Beispiele der Developer-Seite (YAML und TypeScript), zur
 * Build-Zeit. Bewusst schlicht: Kommentare, Schlüssel, Texte, Platzhalter ({{ … }}), Zahlen und
 * Schlüsselwörter. Ergebnis: eine Zeile je Eintrag, als HTML mit <span class="t-…">.
 * Farben stehen in Code.astro (t-key, t-str, t-ph, t-num, t-kw, t-fn, t-com, t-env).
 */

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls: string, text: string) => `<span class="t-${cls}">${escape(text)}</span>`;

/** Text in Anführungszeichen, darin Platzhalter {{ … }} eigens hervorgehoben. */
function string(text: string) {
	return text
		.split(/(\{\{[^}]*\}\})/)
		.map((part) => (part.startsWith('{{') ? span('ph', part) : part ? span('str', part) : ''))
		.join('');
}

/** Wert hinter „schlüssel:“ oder „- “ in YAML. */
function yamlValue(text: string): string {
	const comment = text.match(/^(.*?)(\s+#.*)$/);
	if (comment) return yamlValue(comment[1]) + span('com', comment[2]);
	const value = text.trim();
	if (!value) return escape(text);
	const lead = text.slice(0, text.indexOf(value));
	if (/^['"].*['"]$/.test(value)) return escape(lead) + string(value);
	if (/^(true|false|null|\d[\d.]*\w*)$/.test(value)) return escape(lead) + span('num', value);
	// Flow-Listen und -Maps: Schlüssel darin färben, Rest schlicht.
	if (/^[[{]/.test(value))
		return (
			escape(lead) +
			value
				.split(/([\w-]+(?=:\s))/)
				.map((part, i) => (i % 2 ? span('key', part) : escape(part)))
				.join('')
		);
	return escape(lead) + span('str', value);
}

export function highlightYaml(code: string): string[] {
	return code.split('\n').map((line) => {
		if (/^\s*#/.test(line)) return span('com', line);
		const m = line.match(/^(\s*)(- )?([\w.-]+)(:)(.*)$/);
		if (m) return escape(m[1]) + (m[2] ? span('punct', m[2]) : '') + span('key', m[3]) + span('punct', m[4]) + yamlValue(m[5]);
		const item = line.match(/^(\s*)(- )(.*)$/);
		if (item) return escape(item[1]) + span('punct', item[2]) + yamlValue(item[3]);
		return escape(line);
	});
}

const keywords = new Set(['import', 'from', 'const', 'let', 'new', 'await', 'async', 'export', 'function', 'return', 'if', 'else', 'default']);

export function highlightTs(code: string): string[] {
	const pattern = /(\/\/.*$)|('[^']*'|`[^`]*`|"[^"]*")|(process\.env\.[A-Z_]+)|\b(\d+)\b|\b([A-Za-z_$][\w$]*)\b(\s*\()?/g;
	return code.split('\n').map((line) => {
		let out = '';
		let last = 0;
		for (const m of line.matchAll(pattern)) {
			out += escape(line.slice(last, m.index));
			last = (m.index ?? 0) + m[0].length;
			if (m[1]) out += span('com', m[1]);
			else if (m[2]) out += string(m[2]);
			else if (m[3]) out += span('env', m[3]);
			else if (m[4]) out += span('num', m[4]);
			else if (m[5] && keywords.has(m[5])) out += span('kw', m[5]) + escape(m[6] ?? '');
			else if (m[5] && m[6]) out += span('fn', m[5]) + escape(m[6]);
			else out += escape(m[0]);
		}
		return out + escape(line.slice(last));
	});
}
