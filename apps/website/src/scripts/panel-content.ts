/**
 * Für Skripte, die Panel-Inhalt einrichten (Einblenden, Zeitleiste): Der Inhalt nicht direkt
 * aufgerufener Seiten kommt erst beim Öffnen aus dem <template> (PagePanel), nach
 * astro:page-load. onPanelContent ruft setup beim Seitenaufbau und jedes Mal, wenn ein Panel
 * aufgeht. setup muss mehrfache Aufrufe vertragen (Elemente markieren, die schon laufen).
 */
import { onPage } from './page';

export function onPanelContent(setup: (signal: AbortSignal) => void) {
	onPage((signal) => {
		requestAnimationFrame(() => setup(signal));
		const observer = new MutationObserver((records) => {
			if (records.some((r) => (r.target as Element).hasAttribute('data-open'))) requestAnimationFrame(() => setup(signal));
		});
		document.querySelectorAll('[data-page-panel]').forEach((panel) => observer.observe(panel, { attributes: true, attributeFilter: ['data-open'] }));
		signal.addEventListener('abort', () => observer.disconnect());
	});
}
