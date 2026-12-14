/**
 * Antworten beim Sprechen (Kontakt): Passt ein gesagter Satz zu einer Frage aus der FAQ, kommt
 * deren Antwort im Wortlaut, mit Link aufs Thema. Nichts Ausgedachtes: lieber keine Antwort als
 * eine falsche. Nicht am Fragezeichen erkannt (Spracherkennung setzt es selten), sondern an den
 * Inhaltswörtern der FAQ-Frage: Alle müssen vorkommen (bei nur einem Wort ein langes).
 */
import { faq } from '../data/faq';
import { slug } from '../data/navigation';
import type { LiveEvent } from '../data/contact';

const STOP = new Set(
	'was wie wo wer warum wann wird werden ist sind sein im in ins der die das den dem des ein eine einen einem einer als bei mit fur und oder es sich zu zum zur auf an am ja nicht mehr wenn dann denn also auch noch nur so uns wir ihr euch ich du man da dafur daran gibt geht lasst passiert bedeutet'.split(
		' ',
	),
);

const norm = (text: string) =>
	text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9 ]+/g, ' ');

/** Inhaltswörter, grob auf den Stamm gekürzt (Person, Personen → perso). */
const stems = (text: string) =>
	norm(text)
		.split(/\s+/)
		.filter((w) => w.length > 2 && !STOP.has(w))
		.map((w) => w.slice(0, 5));

const index = faq.map((f) => ({ f, words: [...new Set(stems(f.q))] }));

/** Antwort aus der FAQ zu einem Satz, sonst null. `done`: schon beantwortete Fragen. */
export function answerFor(sentence: string, done: Set<string>): Extract<LiveEvent, { type: 'answer' }> | null {
	const said = new Set(stems(sentence));
	let best: (typeof index)[number] | null = null;
	for (const entry of index) {
		if (done.has(entry.f.q) || !entry.words.length) continue;
		if (!entry.words.every((w) => said.has(w))) continue;
		if (entry.words.length === 1 && entry.words[0].length < 5) continue;
		if (!best || entry.words.length > best.words.length) best = entry;
	}
	if (!best) return null;
	return { type: 'answer', question: best.f.q, answer: best.f.a, href: `/faq#${slug(best.f.topic)}` };
}
