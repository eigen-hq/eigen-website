/**
 * Galerie (panel/Galerie.astro): Bilder zum Durchwischen, Pfeile und Zähler. Global in HeroLayout
 * eingebunden, weil der Panel-Inhalt erst beim Öffnen aus dem <template> kommt (panel-content.ts).
 */
import { onPanelContent } from './panel-content';

onPanelContent((signal) => {
	document.querySelectorAll<HTMLElement>('[data-galerie]:not([data-galerie-ready])').forEach((galerie) => {
		const track = galerie.querySelector<HTMLElement>('[data-track]');
		const prev = galerie.querySelector<HTMLButtonElement>('[data-prev]');
		const next = galerie.querySelector<HTMLButtonElement>('[data-next]');
		const count = galerie.querySelector<HTMLElement>('[data-count]');
		if (!track || !prev || !next || !count) return;
		galerie.setAttribute('data-galerie-ready', '');
		const slides = Array.from(track.children) as HTMLElement[];

		// Stelle eines Bilds in der Spur (offsetLeft zählt ab dem Panel, nicht ab der Spur).
		const at = (i: number) => slides[i].offsetLeft - slides[0].offsetLeft;
		// Bild, dessen linke Kante dem Anfang der Spur am nächsten ist.
		const current = () => {
			const left = track.scrollLeft;
			let best = 0;
			slides.forEach((_, i) => {
				if (Math.abs(at(i) - left) < Math.abs(at(best) - left)) best = i;
			});
			return best;
		};
		const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
		let shown = -1;
		const update = () => {
			const i = atEnd() ? slides.length - 1 : current();
			// Zähler ist aria-live: nur bei neuem Bild schreiben, nicht bei jedem Scroll-Schritt.
			if (i !== shown) {
				shown = i;
				count.textContent = `${i + 1} / ${slides.length}`;
			}
			prev.disabled = track.scrollLeft <= 2;
			next.disabled = atEnd();
		};
		const go = (step: number) => {
			const i = Math.max(0, Math.min(slides.length - 1, current() + step));
			const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
			track.scrollTo({ left: at(i), behavior: reduce ? 'instant' : 'smooth' });
		};

		prev.addEventListener('click', () => go(-1), { signal });
		next.addEventListener('click', () => go(1), { signal });
		track.addEventListener('scroll', update, { signal, passive: true });
		// Seitenwechsel: Markierung weg, damit die Galerie beim nächsten Mal neu eingerichtet wird.
		signal.addEventListener('abort', () => galerie.removeAttribute('data-galerie-ready'));
		update();
	});
});
