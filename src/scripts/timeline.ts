/**
 * Zeitleiste (panel/Timeline.astro): Pfeile blättern Station für Station, mit der Maus lässt
 * sich die Leiste ziehen (Finger und Trackpad scrollen nativ), die Station am Anfang der Leiste
 * ist hervorgehoben. Global in HeroLayout eingebunden, weil der Panel-Inhalt erst beim Öffnen
 * aus dem <template> kommt (panel-content.ts).
 */
import { onPanelContent } from './panel-content';

onPanelContent((signal) => {
	document.querySelectorAll<HTMLElement>('[data-timeline]:not([data-timeline-ready])').forEach((timeline) => {
		const track = timeline.querySelector<HTMLElement>('[data-track]');
		const prev = timeline.querySelector<HTMLButtonElement>('[data-prev]');
		const next = timeline.querySelector<HTMLButtonElement>('[data-next]');
		if (!track || !prev || !next) return;
		timeline.setAttribute('data-timeline-ready', '');
		const stations = Array.from(track.querySelectorAll<HTMLElement>('[data-station]'));
		const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

		// Stelle einer Station in der Leiste (offsetLeft zählt ab dem Panel, nicht ab der Leiste).
		const at = (i: number) => stations[i].offsetLeft - stations[0].offsetLeft;
		const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
		// Station, deren linke Kante dem Anfang der Leiste am nächsten ist.
		const current = () => {
			if (atEnd()) return stations.length - 1;
			const left = track.scrollLeft;
			let best = 0;
			stations.forEach((_, i) => {
				if (Math.abs(at(i) - left) < Math.abs(at(best) - left)) best = i;
			});
			return best;
		};

		let active = 0;
		const update = () => {
			const i = current();
			if (i !== active) {
				stations[active]?.removeAttribute('data-active');
				stations[i].setAttribute('data-active', '');
				active = i;
			}
			prev.disabled = track.scrollLeft <= 2;
			next.disabled = atEnd();
			timeline.toggleAttribute('data-at-end', atEnd());
		};
		const goTo = (i: number) => {
			const target = Math.max(0, Math.min(stations.length - 1, i));
			track.scrollTo({ left: at(target), behavior: reduce() ? 'instant' : 'smooth' });
		};

		prev.addEventListener('click', () => goTo(current() - 1), { signal });
		next.addEventListener('click', () => goTo(current() + 1), { signal });
		track.addEventListener('scroll', update, { signal, passive: true });

		// Ziehen mit der Maus: Leiste folgt dem Zeiger, beim Loslassen rastet die nächste Station
		// ein (in Zugrichtung, wenn kräftig gezogen wurde). Finger und Stift scrollen nativ.
		let startX = 0;
		let startLeft = 0;
		let lastX = 0;
		let lastT = 0;
		let speed = 0;
		let dragging = false;
		let moved = false;
		track.addEventListener(
			'pointerdown',
			(e) => {
				if (e.pointerType !== 'mouse' || e.button !== 0) return;
				dragging = true;
				moved = false;
				startX = lastX = e.clientX;
				startLeft = track.scrollLeft;
				lastT = e.timeStamp;
				speed = 0;
			},
			{ signal },
		);
		window.addEventListener(
			'pointermove',
			(e) => {
				if (!dragging) return;
				const dx = e.clientX - startX;
				if (!moved && Math.abs(dx) < 4) return;
				if (!moved) {
					moved = true;
					track.setAttribute('data-dragging', '');
				}
				track.scrollLeft = startLeft - dx;
				const dt = Math.max(1, e.timeStamp - lastT);
				speed = (e.clientX - lastX) / dt;
				lastX = e.clientX;
				lastT = e.timeStamp;
			},
			{ signal },
		);
		const end = () => {
			if (!dragging) return;
			dragging = false;
			if (!moved) return;
			track.removeAttribute('data-dragging');
			// Schneller Zug (px/ms): zur nächsten Station in Zugrichtung, sonst zur nächstgelegenen.
			if (Math.abs(speed) < 0.4) return goTo(current());
			const left = track.scrollLeft;
			// Letzte Station, die links von der aktuellen Stelle beginnt.
			let before = 0;
			stations.forEach((_, i) => {
				if (at(i) <= left + 1) before = i;
			});
			goTo(speed < 0 ? before + 1 : at(before) >= left - 1 ? before - 1 : before);
		};
		window.addEventListener('pointerup', end, { signal });
		window.addEventListener('pointercancel', end, { signal });
		// Nach einem Zug kein Klick auf Inhalte darunter auslösen.
		track.addEventListener(
			'click',
			(e) => {
				if (moved) {
					e.preventDefault();
					e.stopPropagation();
					moved = false;
				}
			},
			{ signal, capture: true },
		);

		// Seitenwechsel: Markierung weg, damit die Leiste beim nächsten Mal neu eingerichtet wird.
		signal.addEventListener('abort', () => timeline.removeAttribute('data-timeline-ready'));
		update();
	});
});
