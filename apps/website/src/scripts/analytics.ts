/**
 * Ereignisse der Besuchsstatistik (components/Analytics.astro), für Website und Developer-Seite.
 * Seitenaufrufe zählt Umami selbst. Alle Namen stehen hier; die Trichter und Ziele in Umami bauen
 * darauf auf, also nicht umbenennen, ohne sie dort zu ändern.
 *
 * cta_click        { place, plan }   Link zu Registrieren oder Warteliste
 * waitlist_start   {}                erste Eingabe im Formular (oder Adresse von Anmelden übernommen)
 * waitlist_submit  { plan }          gültige Adresse abgeschickt
 * waitlist_joined  { plan }          Server hat sie angenommen, Bestätigungsmail ist unterwegs
 * waitlist_error   { reason }        invalid, rate_limit, unavailable
 * waitlist_link    { result }        Link aus der Mail: confirmed, expired, left, leave_failed
 * contact_start    { mode }          text, voice
 * contact_sent     { topic }
 * contact_error    { reason }        rate_limit, mail_app, failed
 * chapter_viewed   { chapter }       Kapitel stand mindestens eine Sekunde in der Mitte
 * faq_opened       { question }
 * faq_search       { found }         yes, no
 * savings_used     { team, apps }    Sparrechner, in Stufen
 * downloads_opened {}
 * copy             { command }
 * outbound_click   { to }            Ziel außerhalb unserer Seiten
 *
 * Nie mitschicken: Mail-Adressen, Nachrichten, Suchtexte, Schlüssel aus Links.
 */
import { waitlistPath } from '../data/launch';

type Name =
	| 'cta_click'
	| 'waitlist_start'
	| 'waitlist_submit'
	| 'waitlist_joined'
	| 'waitlist_error'
	| 'waitlist_link'
	| 'contact_start'
	| 'contact_sent'
	| 'contact_error'
	| 'chapter_viewed'
	| 'faq_opened'
	| 'faq_search'
	| 'savings_used'
	| 'downloads_opened'
	| 'copy'
	| 'outbound_click';

declare global {
	interface Window {
		umami?: { track: (name?: string, data?: Record<string, string>) => unknown };
		eigenPath: () => string;
	}
}

/** Schickt ein Ereignis, ohne Namen einen Seitenaufruf. Wartet, bis der Zähler geladen ist; ist er
 *  blockiert, passiert nichts. */
export function track(name?: Name, data?: Record<string, string>) {
	if (window.umami) window.umami.track(name, data);
	else
		document
			.querySelector('script[data-website-id]')
			?.addEventListener('load', () => window.umami?.track(name, data), { once: true });
}

const sent = new Set<string>();
/** Wie track, aber je Schlüssel nur einmal pro Besuch der Seite. */
export function trackOnce(key: string, name: Name, data?: Record<string, string>) {
	if (sent.has(key)) return;
	sent.add(key);
	track(name, data);
}

const timers: Partial<Record<Name, number>> = {};
/** Erst wenn anderthalb Sekunden nichts mehr kommt (Tippen, Schieben). */
function trackSettled(name: Name, data: () => Record<string, string> | null) {
	clearTimeout(timers[name]);
	timers[name] = window.setTimeout(() => {
		const value = data();
		if (value) track(name, value);
	}, 1500);
}

const chapters = '[data-chapter][id], .chapter[id]';

/** Wo ein Link steht: Kopf, Fuß, Kapitel oder der Hero. */
const placeOf = (el: Element) =>
	el.closest('header.header, header.nav') ? 'header' : el.closest('footer') ? 'footer' : (el.closest(chapters)?.id ?? 'hero');

// In der Capture-Phase: Router, Panels und Warteliste halten Klicks sonst auf.
document.addEventListener(
	'click',
	(event) => {
		// Nur echte Klicks: auth.ts klickt selbst einen Link zur Warteliste.
		if (!event.isTrusted || !(event.target instanceof Element)) return;
		const target = event.target;

		const command = target.closest<HTMLElement>('[data-copy], [data-dev-copy]');
		if (command) return track('copy', { command: command.dataset.copy ?? command.dataset.devCopy ?? '' });

		if (target.closest('[data-download-toggle]')) return trackOnce('downloads', 'downloads_opened');

		const question = target.closest('[data-faq-item] summary');
		if (question) {
			if (!question.closest('details')?.open) track('faq_opened', { question: question.textContent?.trim() ?? '' });
			return;
		}

		const link = target.closest<HTMLAnchorElement>('a[href]');
		if (!link || link.matches('[data-waitlist-again], [data-waitlist-unsubscribe]')) return;
		const url = new URL(link.href);
		if (url.protocol === 'mailto:') return track('outbound_click', { to: 'mailto' });
		if (url.origin !== location.origin && !/(^|\.)eigen-platform\.com$/.test(url.hostname))
			return track('outbound_click', { to: url.hostname + url.pathname.replace(/\/$/, '') });
		if (url.pathname === '/signup' || url.pathname === waitlistPath)
			track('cta_click', { place: placeOf(link), plan: url.hash.slice(1) || 'kostenlos' });
	},
	true,
);

/** Zahl in Stufen: „1-5“, „6-20“, „21-50“, „51+“. */
const step = (value: string) => {
	const n = Number(value);
	return n === 0 ? '0' : n <= 5 ? '1-5' : n <= 20 ? '6-20' : n <= 50 ? '21-50' : '51+';
};

document.addEventListener('input', (event) => {
	const input = event.target;
	if (!event.isTrusted || !(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
	if (input.matches('[data-waitlist-form] input[type="email"]')) trackOnce('waitlist', 'waitlist_start');
	else if (input.matches('[data-contact-message]')) trackOnce('contact-text', 'contact_start', { mode: 'text' });
	else if (input.matches('[data-faq-search]'))
		trackSettled('faq_search', () => {
			const empty = input.closest('[data-faq]')?.querySelector('[data-faq-empty]');
			return input.value.trim() ? { found: empty?.hasAttribute('data-off') ? 'yes' : 'no' } : null;
		});
	else if (input.matches('[data-savings] input[type="range"]'))
		trackSettled('savings_used', () => {
			const value = (name: string) =>
				step(input.closest('[data-savings]')?.querySelector<HTMLInputElement>(`[${name}]`)?.value ?? '0');
			return { team: value('data-team-size'), apps: value('data-paid-apps') };
		});
});

// Kapitel in der Mitte der Seite oder des offenen Panels: zweimal in Folge dasselbe heißt mindestens
// eine Sekunde. Abfragen statt beobachten, weil Panels ihren Inhalt erst beim Öffnen bekommen.
let current = '';
setInterval(() => {
	if (document.hidden) return;
	const box = document.querySelector('[data-page-panel][data-open]')?.getBoundingClientRect();
	const [x, y] = box ? [box.left + box.width / 2, box.top + box.height / 2] : [innerWidth / 2, innerHeight / 2];
	const id = document.elementFromPoint(x, y)?.closest(chapters)?.id;
	const chapter = id ? `${window.eigenPath()}#${id}` : '';
	if (chapter && chapter === current) trackOnce(chapter, 'chapter_viewed', { chapter });
	current = chapter;
}, 1000);

// Widerspruch in der Datenschutzerklärung (Rechtliches.astro): Umami liest den Eintrag vor jedem
// Senden. Der Stand hängt an html, weil der Text erst beim Öffnen des Panels da ist.
const offKey = 'umami.disabled';
const syncOff = () => document.documentElement.toggleAttribute('data-analytics-off', localStorage.getItem(offKey) !== null);
document.addEventListener('astro:page-load', syncOff);
document.addEventListener('click', (event) => {
	if (!(event.target instanceof Element && event.target.closest('[data-analytics-toggle]'))) return;
	if (localStorage.getItem(offKey) === null) localStorage.setItem(offKey, '1');
	else localStorage.removeItem(offKey);
	syncOff();
});
