/**
 * Einblenden beim ersten Blick (Produkt-Seite): Elemente mit [data-reveal] stehen ohne Skript und
 * ohne Bewegungswunsch gleich fertig da. Mit Skript gehen sie erst in den Ausgangszustand
 * (data-reveal="wait") und spielen ab (data-reveal="play"), sobald sie zu 40 % im Bild sind
 * (hohe Elemente: sobald die Oberkante 20 % über dem unteren Rand ist).
 * Die Komponenten legen in CSS fest, wie „wait“ aussieht und wie es zu „play“ übergeht; der
 * Sprung nach „wait“ selbst ist ohne Übergang (global.css), sonst liefe er sichtbar rückwärts.
 * Global in HeroLayout eingebunden (Panel-Inhalt kommt erst beim Öffnen, siehe panel-content.ts).
 */
import { onPanelContent } from './panel-content';

onPanelContent((signal) => {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
	// Nur, was noch nicht beobachtet wird (setup läuft bei jedem Öffnen eines Panels).
	const items = document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal-seen])');
	if (!items.length) return;
	// „wait“ erst im ersten Rückruf setzen: Kommt keiner (Seite im Hintergrund, kein Rendern),
	// bleibt der fertige Zustand stehen statt des Ausgangszustands.
	const play = (entries: IntersectionObserverEntry[], io: IntersectionObserver) => {
		for (const e of entries) {
			const el = e.target as HTMLElement;
			if (el.dataset.reveal !== 'wait') {
				el.dataset.reveal = 'wait';
				if (!e.isIntersecting) continue;
				void el.offsetWidth; // Ausgangszustand anwenden, bevor es losgeht
				requestAnimationFrame(() => (el.dataset.reveal = 'play'));
			} else if (e.isIntersecting) {
				el.dataset.reveal = 'play';
			} else continue;
			io.unobserve(el);
		}
	};
	// Kurze Elemente: ab 40 % im Bild. Hohe (mehr als halber Bildschirm, z. B. Zusammenspiel
	// auf dem Handy): sobald die Oberkante im unteren Fünftel ist, sonst starten sie zu spät.
	const short = new IntersectionObserver(play, { threshold: 0.4 });
	const tall = new IntersectionObserver(play, { threshold: 0, rootMargin: '0px 0px -20% 0px' });
	items.forEach((el) => {
		el.setAttribute('data-reveal-seen', '');
		(el.offsetHeight > innerHeight / 2 ? tall : short).observe(el);
	});
	signal.addEventListener('abort', () => {
		short.disconnect();
		tall.disconnect();
		// Seitenwechsel: Ungespieltes zurück auf fertig, beim nächsten Mal neu beobachten.
		items.forEach((el) => {
			el.removeAttribute('data-reveal-seen');
			if (el.dataset.reveal !== 'play') el.setAttribute('data-reveal', '');
		});
	});
});
