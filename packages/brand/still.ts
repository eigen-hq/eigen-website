/**
 * „Bewegung anhalten“ (WCAG 2.2.2): Was von selbst weiterläuft (Wörter im Hero, Laufleisten,
 * schimmernde Schrift), hält auf einen Klick an und läuft auf den nächsten weiter. Gilt, solange
 * die Seite offen ist, gespeichert wird nichts. Wer im Gerät weniger Bewegung eingestellt hat,
 * sieht den Knopf nicht: Dort steht ohnehin alles.
 *
 * CSS: Endlose Animationen tragen `animation-play-state: var(--loop)` (tokens.css).
 * Skripte fragen vor jedem Schritt isStill().
 * Knopf: <button type="button" data-still-toggle>Bewegung anhalten</button>, beliebig viele.
 */
let still = false;

export const isStill = () => still;

const apply = () => {
	document.documentElement.toggleAttribute('data-still', still);
	for (const button of document.querySelectorAll('[data-still-toggle]')) {
		button.textContent = still ? 'Bewegung fortsetzen' : 'Bewegung anhalten';
	}
};

/** Einmal je Seite aufrufen. Lauscht am Dokument, Knöpfe dürfen später dazukommen. */
export function listenForStill() {
	document.addEventListener('click', (event) => {
		if (!(event.target as Element).closest('[data-still-toggle]')) return;
		still = !still;
		apply();
	});
	// Astros Router tauscht die Attribute von <html> und den Inhalt (nur Website).
	document.addEventListener('astro:after-swap', apply);
}
