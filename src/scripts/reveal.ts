/**
 * Einblenden beim ersten Blick (Produkt-Seite): Elemente mit [data-reveal] stehen ohne Skript und
 * ohne Bewegungswunsch gleich fertig da. Mit Skript gehen sie erst in den Ausgangszustand
 * (data-reveal="wait") und spielen ab (data-reveal="play"), sobald sie zu 40 % im Bild sind.
 * Die Komponenten legen in CSS fest, wie „wait“ aussieht und wie es zu „play“ übergeht.
 */
import { onPage } from './page';

onPage((signal) => {
	const items = document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal="play"])');
	if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
	// „wait“ erst im ersten Rückruf setzen: Kommt keiner (Seite im Hintergrund, kein Rendern),
	// bleibt der fertige Zustand stehen statt des Ausgangszustands.
	const io = new IntersectionObserver(
		(entries) => {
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
		},
		{ threshold: 0.4 },
	);
	items.forEach((el) => io.observe(el));
	signal.addEventListener('abort', () => io.disconnect());
});
