/**
 * Suche auf der Seite FAQ: filtert Fragen und Antworten beim Tippen, Themen ohne Treffer klappen zu. Lauscht am Dokument,
 * weil der Seiteninhalt erst beim Öffnen aus dem <template> kommt (PagePanel).
 * Steht ein Treffer nur in der Antwort, klappt die Frage auf; beim Leeren wieder zu.
 */
const norm = (text: string) =>
	text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '');

let counting = 0;

function filter(root: Element, query: string) {
	const words = norm(query).split(/\s+/).filter(Boolean);
	let hits = 0;
	root.querySelectorAll<HTMLElement>('[data-faq-item]').forEach((item) => {
		const details = item.querySelector('details');
		if (!details) return;
		const q = norm(item.querySelector('summary')?.textContent ?? '');
		const a = norm(item.querySelector('.answer')?.textContent ?? '');
		const match = words.every((w) => q.includes(w) || a.includes(w));
		item.toggleAttribute('data-off', !match);
		if (match) hits++;
		// Treffer nur in der Antwort: aufklappen, damit man ihn sieht; vom Suchen geöffnete wieder schließen.
		const inAnswerOnly = match && words.length > 0 && !words.every((w) => q.includes(w));
		if (inAnswerOnly && !details.open) {
			details.open = true;
			item.dataset.autoOpen = '';
		} else if (!inAnswerOnly && 'autoOpen' in item.dataset) {
			details.open = false;
			delete item.dataset.autoOpen;
		}
	});
	root.querySelectorAll('[data-faq-topic]').forEach((topic) => {
		topic.toggleAttribute('data-off', !topic.querySelector('[data-faq-item]:not([data-off])'));
	});
	root.querySelector('[data-faq-empty]')?.toggleAttribute('data-off', hits > 0);
	// Vorlesen erst, wenn das Tippen ruht, sonst spricht jeder Buchstabe dazwischen.
	clearTimeout(counting);
	const count = root.querySelector('[data-faq-count]');
	counting = window.setTimeout(() => {
		if (count) count.textContent = !words.length ? '' : hits === 0 ? 'Keine passende Frage gefunden' : hits === 1 ? '1 Frage gefunden' : `${hits} Fragen gefunden`;
	}, 600);
}

document.addEventListener('input', (e) => {
	const input = e.target;
	if (!(input instanceof HTMLInputElement) || !input.matches('[data-faq-search]')) return;
	input.parentElement?.toggleAttribute('data-filled', input.value !== '');
	const root = input.closest('[data-faq]');
	if (root) filter(root, input.value);
});

// Eigenes Löschen-X: Feld leeren, Liste zurücksetzen, Fokus bleibt im Feld.
document.addEventListener('click', (e) => {
	const clear = e.target instanceof Element ? e.target.closest('[data-faq-clear]') : null;
	const input = clear?.parentElement?.querySelector<HTMLInputElement>('[data-faq-search]');
	if (!input) return;
	input.value = '';
	input.dispatchEvent(new Event('input', { bubbles: true }));
	input.focus();
});
