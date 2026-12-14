/**
 * Bildschirmtastatur (Handy): Safari schiebt die Hero-Seite nicht hoch (sie scrollt nie,
 * HeroLayout), die Tastatur läge über dem Feld. Solange ein Feld im Panel Fokus hat und die
 * Tastatur offen ist, steht ihre Höhe als --keyboard an <html> (PagePanel gibt unten so viel Platz
 * dazu), und das Panel scrollt das Feld nach oben, knapp unter den Rand des Sheets.
 * Feste Stelle statt „knapp über der Tastatur“: Safari meldet die Lage des sichtbaren Bereichs
 * (visualViewport.offsetTop) bei gesperrter Seite verschoben, ohne ihn zu verschieben.
 * Eingebunden von HeroLayout.
 */
import { onPage } from './page';

const root = document.documentElement;
/** Abstand des Felds zum oberen Inhaltsrand des Sheets (Platz für die Zeile darüber). */
const ABOVE = 48;
/** Ab dieser Höhe gilt der fehlende Platz als Tastatur (nicht nur Safaris Leisten). */
const MIN_KEYBOARD = 120;

onPage((signal) => {
	const vv = window.visualViewport;
	if (!vv) return;
	let field: HTMLElement | null = null;

	const update = () => {
		const open = Math.max(0, Math.round(innerHeight - vv.height));
		const keyboard = field && open >= MIN_KEYBOARD ? open : 0;
		root.style.setProperty('--keyboard', `${keyboard}px`);
		const scroller = field?.closest<HTMLElement>('[data-page-scroll]');
		if (!field || !scroller || !keyboard) return;
		// Erst nach dem neuen Platz unten messen.
		requestAnimationFrame(() => {
			if (!field) return;
			const top = scroller.getBoundingClientRect().top + parseFloat(getComputedStyle(scroller).paddingTop) + ABOVE;
			const over = field.getBoundingClientRect().top - top;
			if (over > 1) scroller.scrollBy({ top: over, behavior: 'smooth' });
		});
	};

	document.addEventListener(
		'focusin',
		(event) => {
			const el = event.target as HTMLElement | null;
			field = el?.matches?.('input, textarea') && el.closest('[data-page-scroll]') ? el : null;
			update();
		},
		{ signal },
	);
	document.addEventListener(
		'focusout',
		() => {
			field = null;
			// Wechsel zum nächsten Feld: focusin kommt gleich danach, dann gilt wieder dessen Höhe.
			setTimeout(() => !field && update(), 100);
		},
		{ signal },
	);
	vv.addEventListener('resize', update, { signal });
	signal.addEventListener('abort', () => root.style.removeProperty('--keyboard'));
});
