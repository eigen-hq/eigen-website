/**
 * Was das Maskottchen beim Tippen macht: aus der Änderung im Feld (vorher → nachher, Art der
 * Eingabe) wird höchstens eine Reaktion. Deterministisch: gleiche Eingabe, gleiche Reaktion,
 * kein Zufall. Reihenfolge = Vorrang, die erste passende Regel gewinnt.
 *
 *   Einfügen (≥ 30 Zeichen)        paste      staunt, liest schnell hin und her
 *   viel auf einmal weg (≥ 20)    whoosh     weicht zurück
 *   :) :-) 🙂 😊 😀 ❤️ …            happy      lacht mit (^^-Augen)
 *   :D xD haha hihi lol 😂 😄 …     laugh      lacht laut, wackelt
 *   ;) ;-) 😉                      wink       zwinkert
 *   :( :-( 🙁 😞 😢 …              sad        fühlt mit
 *   WORT IN GROSSBUCHSTABEN (≥ 4) shout      erschrickt
 *   !!! (und mehr) / !! / !       bang3/2/1  immer mehr Staunen
 *   ?? (und mehr) / ?             ask2/ask   Kopf schief, Braue hoch
 *   ... oder …                    think      überlegt, schaut nach oben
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
 */
import type { Reaction } from './contact-mascot';

const WORDS: [RegExp, Reaction][] = [
	[/^(hallo|hallöchen|hello|hi|hey|moin|moinsen|servus|grüezi|tach|guten(tag|morgen|abend))$/, 'hello'],
	[/^(danke|dankeschön|vielen?dank|merci|thx|thanks|thank)$/, 'thanks'],
	[/^eigen$/, 'proud'],
	[/^(fehler|problem|probleme|bug|bugs|kaputt|absturz|stürzt|hilfe|gehtnicht|leider)$/, 'worry'],
	[/^(dringend|sofort|asap|eilig|schnellstmöglich|notfall)$/, 'urgent'],
];

const HAPPY = /(?::-?\)|:\]|\(:|🙂|😊|😀|😃|☺️?|❤️?|💙|💚|👍|🙌|✨)$/u;
const LAUGH = /(?::-?D|xD|XD|(?:ha){2,}|(?:hi){2,}|(?:he){2,}|lol|😂|🤣|😄|😆|😁)$/u;
const WINK = /(?:;-?\)|😉|😜)$/u;
const SAD = /(?::-?\(|:\/|🙁|😞|😢|😭|☹️?|😕)$/u;

export class Reactor {
	private last = '';
	private deletes = 0;
	private lastDeleteAt = 0;

	/** Feld neu (Laden, Senden, Zusammenfassung eingefügt): ohne Reaktion übernehmen. */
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
			if (removed > 1 || this.deletes === 4) return 'erase';
			return 'oops';
		}
		this.deletes = 0;

		if (added <= 0) return null;
		const typed = value.slice(caret - added, caret);

		if (LAUGH.test(head)) return 'laugh';
		if (HAPPY.test(head)) return 'happy';
		if (WINK.test(head)) return 'wink';
		if (SAD.test(head)) return 'sad';

		// Großbuchstaben: einmal, beim 4. in Folge.
		if (/\p{Lu}$/u.test(typed) && /(?:^|[^\p{L}])\p{Lu}{4}$/u.test(head)) return 'shout';

		const bangs = head.match(/!+$/)?.[0].length ?? 0;
		const asks = head.match(/\?+$/)?.[0].length ?? 0;
		const lastWord = completedWord(head);
		const word = lastWord && WORDS.find(([re]) => re.test(lastWord))?.[1];

		// Wort mit „!“ dahinter („Hallo!“, „Danke!!“): das Wort zählt mehr als ein einzelnes „!“.
		if (word && bangs <= 1) return word;
		if (bangs >= 3) return 'bang3';
		if (bangs === 2) return 'bang2';
		if (asks >= 2) return 'ask2';
		if (asks === 1) return 'ask';
		if (/(?:\.\.\.|…)$/.test(head)) return 'think';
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
