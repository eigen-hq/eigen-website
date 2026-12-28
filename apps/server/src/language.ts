/**
 * Sprache einer Antwort oder Mail. Die Seiten der Website sind je Sprache gebaut (packages/words);
 * was der Server selbst schreibt, steht hier als Paar da: say('Deutsch', 'English'). Es gilt die
 * Sprache des Browsers, bei Mails die, in der jemand sie angefordert hat.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { toEnglish } from '@eigen/words/paths';
import { euro } from '../../website/src/data/tiers';

export type Language = 'de' | 'en';
const current = new AsyncLocalStorage<Language>();

export const language = () => current.getStore() ?? 'de';
export const inLanguage = <T>(lang: string | undefined, work: () => T): T => current.run(lang === 'en' ? 'en' : 'de', work);

/** Lieblingssprache des Browsers. Wer weder Deutsch noch Englisch nennt, bekommt Englisch. */
export function languageOf(req: Request): Language {
	const header = req.headers.get('Accept-Language');
	if (!header || header.trim() === '*') return 'de';
	const wanted = header
		.split(',')
		.map((part) => ({ lang: part.trim().slice(0, 2).toLowerCase(), q: Number(/;\s*q=([\d.]+)/.exec(part)?.[1] ?? 1) }))
		.filter((w) => (w.lang === 'de' || w.lang === 'en') && w.q > 0)
		.sort((a, b) => b.q - a.q);
	return wanted[0]?.lang === 'de' ? 'de' : 'en';
}

export const say = (german: string, english: string) => (language() === 'en' ? english : german);
/** Adresse auf der Website, deutsch angegeben. */
export const at = (address: string) => (language() === 'en' ? toEnglish(address) : address);
export const money = (value: number) => euro(value, false, language());
