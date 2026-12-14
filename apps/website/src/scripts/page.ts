/**
 * Seitenwechsel ohne Neuladen (ClientRouter): Skripte laufen nur einmal, Seiten wechseln
 * aber oft. onPage startet init bei jedem Seitenaufbau (auch dem ersten) neu und gibt ein
 * Signal mit, das beim nächsten Wechsel abbricht. Alle Listener und Timer, die nicht an
 * Elementen der Seite hängen, nutzen dieses Signal → nichts läuft doppelt weiter.
 */
export function onPage(init: (signal: AbortSignal) => void) {
	document.addEventListener('astro:page-load', () => {
		const controller = new AbortController();
		document.addEventListener('astro:before-swap', () => controller.abort(), { once: true });
		init(controller.signal);
	});
}
