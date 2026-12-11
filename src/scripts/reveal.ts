/**
 * Einblenden beim ersten Blick (Produkt-Seite): Elemente mit [data-reveal] stehen ohne Skript und
 * ohne Bewegungswunsch gleich fertig da. Mit Skript gehen sie erst in den Ausgangszustand
 * (data-reveal="wait") und spielen ab (data-reveal="play"), sobald sie zur Hälfte im Bild sind.
 * Die Komponenten legen in CSS fest, wie „wait“ aussieht und wie es zu „play“ übergeht.
 */
import { onPage } from './page';

onPage((signal) => {
	const items = document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-reveal="play"])');
	if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				(e.target as HTMLElement).dataset.reveal = 'play';
				io.unobserve(e.target);
			}
		},
		{ threshold: 0.4 },
	);
	items.forEach((el) => {
		el.dataset.reveal = 'wait';
		io.observe(el);
	});
	signal.addEventListener('abort', () => io.disconnect());
});
