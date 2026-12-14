/**
 * Zufällige Reihenfolge (Über uns, Team): Geschwister mit [data-shuffle] tauschen bei jedem
 * Aufruf zufällig die Plätze, damit niemand immer zuerst steht. Die Seite des Fotos
 * (data-side) bleibt am Platz: oben links, darunter rechts. Ohne Skript gilt die Reihenfolge
 * aus dem Code. Global in HeroLayout eingebunden (Panel-Inhalt kommt erst beim Öffnen,
 * siehe panel-content.ts).
 */
import { onPanelContent } from './panel-content';

onPanelContent(() => {
	const groups = new Map<Element, HTMLElement[]>();
	document.querySelectorAll<HTMLElement>('[data-shuffle]:not([data-shuffled])').forEach((el) => {
		const parent = el.parentElement;
		if (!parent) return;
		groups.set(parent, [...(groups.get(parent) ?? []), el]);
	});
	groups.forEach((items) => {
		const sides = items.map((el) => el.dataset.side);
		// Platzhalter an den alten Stellen, dann gemischt wieder einsetzen (Fisher-Yates).
		const slots = items.map((el) => {
			const slot = document.createComment('');
			el.replaceWith(slot);
			return slot;
		});
		const mixed = [...items];
		for (let i = mixed.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[mixed[i], mixed[j]] = [mixed[j], mixed[i]];
		}
		mixed.forEach((el, i) => {
			slots[i].replaceWith(el);
			if (sides[i]) el.dataset.side = sides[i];
			el.setAttribute('data-shuffled', '');
		});
	});
});
