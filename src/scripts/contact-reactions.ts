/**
 * Was das Maskottchen beim Tippen macht: aus der Änderung im Feld (vorher → nachher, Art der
 * Eingabe) wird höchstens eine Reaktion. Deterministisch: gleiche Eingabe, gleiche Reaktion,
 * kein Zufall. Reihenfolge = Vorrang, die erste passende Regel gewinnt.
 *
 *   Einfügen (≥ 30 Zeichen)        paste      staunt, liest schnell hin und her
 *   viel auf einmal weg (≥ 20)    whoosh     weicht zurück
 *   Smileys und Emojis (Pakete emoticon und emoji-emotion, siehe moodOf):
 *     :D xD :'D 😂 😄 🤣 …          laugh      lacht laut, wackelt
 *     ;) ;-) ;P 😉 😏 …              wink       zwinkert
 *     :o :O 😮 😲 😱 …              wow        staunt mit offenem Mund
 *     🤔                            think      überlegt
 *     >:( :@ 😡 👿 …                worry      besorgt
 *     sonst positiv (:) <3 👍 …)   happy      lacht mit (^^-Augen)
 *     sonst negativ (:( :/ 😢 …)    sad        fühlt mit
 *   haha hihi hehe lol            laugh
 *   WORT IN GROSSBUCHSTABEN (≥ 4) shout      erschrickt
 *   !!! / !! / !                  bang3/2/1  immer mehr Staunen (ab dem 4. nichts mehr)
 *   ?? / ?                        ask2/ask   Kopf schief, Braue hoch (ab dem 3. nichts mehr)
 *   ... oder …                    think      überlegt, schaut nach oben (nicht bei jedem Punkt mehr)
 *   Wort fertig (Leerzeichen/Satzzeichen danach):
 *     hallo hi hey moin servus …  hello      winkt mit dem Kopf
 *     danke merci thx …           thanks     freut sich
 *     eigen                       proud      wird kurz zum Logo
 *     fehler problem bug kaputt … worry      besorgt
 *     dringend sofort asap eilig  urgent     hellwach
 *   neue Zeile                    newline    Nicken, Blick nach links
 *   je 300 Zeichen                milestone  anerkennendes Nicken
 *   mehrere gelöscht / 4. Löschen in Folge   erase   Augen zu, Kopfschütteln
 *   ein Zeichen gelöscht          oops       kurz zusammengekniffen
 *   sonst: Zeichen getippt        (keine; nur Nicken und Blick zur Schreibmarke)
 *
 * Beim Sprechen (heard): je fertigem Satz höchstens eine Reaktion, dieselben Wörter und
 * Zeichen wie beim Tippen: Gruß am Anfang, danke, Sorge, Eile, Lachen, „?“, „!“, „Eigen“.
 *
 * Gehaltene Taste (Löschen, „!“, Großbuchstaben …): jede Reaktion höchstens einmal je Folge,
 * sonst startet sie bei jedem Tastenanschlag neu und das Maskottchen zittert. Löschen in Folge
 * (Abstand < 600 ms): oops am Anfang, erase einmal beim 4., dazwischen und danach nichts.
 */
import { emoticon } from 'emoticon';
import { emojiEmotion } from 'emoji-emotion';
import type { Reaction } from './contact-mascot';

const WORDS: [RegExp, Reaction][] = [
	[/^(hallo|hallöchen|hello|hi|hey|moin|moinsen|servus|grüezi|tach|guten(tag|morgen|abend))$/, 'hello'],
	[/^(danke|dankeschön|vielen?dank|merci|thx|thanks|thank)$/, 'thanks'],
	[/^eigen$/, 'proud'],
	[/^(fehler|problem|probleme|bug|bugs|kaputt|absturz|stürzt|hilfe|gehtnicht|leider)$/, 'worry'],
	[/^(dringend|sofort|asap|eilig|schnellstmöglich|notfall)$/, 'urgent'],
];

/** Lachen als Wort (Smileys und Emojis kommen aus den Paketen). */
const LAUGH_WORD = /(?:^|[^\p{L}])(?:(?:ha){2,}|(?:hi){2,}|(?:he){2,}|lol)$/iu;

/** Emoji-Namen (gemoji) mit eigener Reaktion; alle anderen nach Stimmung (polarity). */
const BY_NAME: Record<string, Reaction> = {
	joy: 'laugh', rofl: 'laugh', laughing: 'laugh', smile: 'laugh', grin: 'laugh', grinning: 'laugh', joy_cat: 'laugh',
	wink: 'wink', smirk: 'wink', stuck_out_tongue_winking_eye: 'wink',
	open_mouth: 'wow', astonished: 'wow', hushed: 'wow', scream: 'wow', flushed: 'wow',
	thinking: 'think',
	angry: 'worry', rage: 'worry', imp: 'worry', fu: 'worry', pouting_cat: 'worry', smiling_imp: 'worry',
};

/** Emoji → Name und Stimmung (-4 … 4), ohne Variantenzeichen (U+FE0F). */
const bare = (e: string) => e.replace(/\uFE0F/g, '');
const EMOJI = new Map(emojiEmotion.map((e) => [bare(e.emoji), e]));

/**
 * Text-Smileys → Emoji. Ohne die, die mit Buchstabe oder Ziffer anfangen und in normalem Text
 * vorkommen („Variante B)“, „Schritt 8)“, „Faktor x)“); xD und XD bleiben. Längste zuerst,
 * damit „>:(“ vor „:(“ greift.
 */
const SMILEYS = emoticon
	.flatMap((e) => e.emoticons.map((text) => ({ text, emoji: e.emoji })))
	.filter(({ text }) => !/^[\p{L}\p{N}]/u.test(text) || /^[xX]-?D$/.test(text))
	.sort((a, b) => b.text.length - a.text.length);

/** Stimmung zu einem Emoji: eigene Reaktion nach Name, sonst nach Vorzeichen. */
function moodOf(emoji: string): Reaction | null {
	const entry = EMOJI.get(bare(emoji));
	if (!entry) return null;
	if (BY_NAME[entry.name]) return BY_NAME[entry.name];
	if (entry.polarity > 0) return 'happy';
	if (entry.polarity < 0) return 'sad';
	return null;
}

/** Smiley oder Emoji direkt vor der Schreibmarke → Reaktion. */
function faceAt(head: string): Reaction | null {
	// Emoji: letztes Schriftzeichen (Graphem), auch mit Hautfarbe oder Variantenzeichen.
	const last = head.match(/\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*$/u)?.[0];
	if (last) return moodOf(last);
	// Text-Smiley: am Anfang oder nach Leerzeichen, damit „Uhr 10:30)“ nichts auslöst.
	for (const { text, emoji } of SMILEYS) {
		if (head.endsWith(text) && /(?:^|\s)$/.test(head.slice(0, -text.length))) return moodOf(emoji);
	}
	if (LAUGH_WORD.test(head)) return 'laugh';
	return null;
}

export class Reactor {
	private last = '';
	private deletes = 0;
	private lastDeleteAt = 0;

	/** Stand übernehmen, ohne zu reagieren: bei jedem Fokus aufs Feld (danach zählt nur Getipptes). */
	reset(value: string) {
		this.last = value;
		this.deletes = 0;
	}

	next(value: string, caret: number, inputType: string): Reaction | null {
		const before = this.last;
		this.last = value;
		const added = value.length - before.length;
		const head = value.slice(0, caret);
		const now = performance.now();

		if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop') {
			return added >= 30 ? 'paste' : null;
		}

		if (added < 0 || inputType.startsWith('delete')) {
			const removed = -added;
			if (removed >= 20 || (before.trim() && !value.trim())) {
				this.deletes = 0;
				return 'whoosh';
			}
			this.deletes = now - this.lastDeleteAt < 600 ? this.deletes + 1 : 1;
			this.lastDeleteAt = now;
			if (this.deletes === 4) return 'erase';
			if (this.deletes > 1) return null;
			return removed > 1 ? 'erase' : 'oops';
		}
		this.deletes = 0;

		if (added <= 0) return null;
		const typed = value.slice(caret - added, caret);

		const face = faceAt(head);
		if (face) return face;

		// Großbuchstaben: einmal, beim 4. in Folge.
		if (/\p{Lu}$/u.test(typed) && /(?:^|[^\p{L}])\p{Lu}{4}$/u.test(head)) return 'shout';

		const bangs = head.match(/!+$/)?.[0].length ?? 0;
		const asks = head.match(/\?+$/)?.[0].length ?? 0;
		const lastWord = completedWord(head);
		const word = lastWord && WORDS.find(([re]) => re.test(lastWord))?.[1];

		// Wort mit „!“ dahinter („Hallo!“, „Danke!!“): das Wort zählt mehr als ein einzelnes „!“.
		if (word && bangs <= 1) return word;
		if (bangs === 3) return 'bang3';
		if (bangs === 2) return 'bang2';
		if (asks === 2) return 'ask2';
		if (asks === 1) return 'ask';
		if (/(?:(?:^|[^.])\.\.\.|(?:^|[^…])…)$/.test(head)) return 'think';
		if (bangs === 1) return 'bang1';
		if (word) return word;

		if (typed.includes('\n')) return 'newline';
		if (Math.floor(value.length / 300) > Math.floor(before.length / 300)) return 'milestone';
		return null;
	}
}

/**
 * Das gerade beendete Wort: nur wenn das letzte Zeichen der erste Trenner nach dem Wort ist
 * (Leerzeichen, Satzzeichen, Zeile), damit „Hallo! “ nur einmal grüßt. Klein, ohne Leerzeichen dazwischen bei Zwei-Wort-Grüßen („guten Tag“).
 */
function completedWord(head: string) {
	const m = head.match(/([\p{L}]+)(?:\s+([\p{L}]+))?[\s.,!?;:)]$/u);
	if (!m) return null;
	const one = m[2] ?? m[1];
	const two = m[2] ? m[1] + m[2] : null;
	const low = (w: string) => w.toLowerCase();
	if (two && WORDS.some(([re]) => re.test(low(two)))) return low(two);
	return low(one);
}

/**
 * Reaktion auf einen gesprochenen Satz (Mitschrift, ein fertiger Satz). Wie beim Tippen, nur
 * auf den ganzen Satz: ein Gruß zählt nur am Anfang, sonst gewinnt das Wichtigere (Dank und
 * Sorge vor Frage und Ausruf, „Eigen“ zuletzt).
 */
export function heard(sentence: string): Reaction | null {
	const words = sentence.toLowerCase().match(/\p{L}+/gu) ?? [];
	const kind = (w: string) => WORDS.find(([re]) => re.test(w))?.[1] ?? null;
	// Zwei-Wort-Grüße („guten Tag“) zusammen prüfen.
	if (kind(words[0] ?? '') === 'hello' || kind((words[0] ?? '') + (words[1] ?? '')) === 'hello') return 'hello';
	const found = new Set(words.map(kind));
	for (let i = 0; i + 1 < words.length; i++) found.add(kind(words[i] + words[i + 1]));
	if (found.has('thanks')) return 'thanks';
	if (found.has('worry')) return 'worry';
	if (found.has('urgent')) return 'urgent';
	if (words.some((w) => /^(?:(?:ha){2,}|(?:hi){2,}|(?:he){2,}|lol)$/.test(w))) return 'laugh';
	const end = sentence.trim();
	if (/\?{2,}$/.test(end)) return 'ask2';
	if (/\?$/.test(end)) return 'ask';
	if (/!$/.test(end)) return 'bang1';
	if (found.has('proud')) return 'proud';
	return null;
}
