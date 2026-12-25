/**
 * Feld als falsch ausweisen: Screenreader sagen am Feld, dass etwas nicht stimmt, und lesen den
 * Hinweis darunter (status) mit vor (WCAG 3.3.1). Sobald man weitertippt, gilt es wieder als richtig.
 */
let count = 0;

export function markField(field: HTMLInputElement | HTMLTextAreaElement, status: HTMLElement | null, wrong: boolean) {
	if (!wrong) {
		field.removeAttribute('aria-invalid');
		field.removeAttribute('aria-describedby');
		return;
	}
	field.setAttribute('aria-invalid', 'true');
	if (status) {
		status.id ||= `field-status-${++count}`;
		field.setAttribute('aria-describedby', status.id);
	}
	field.addEventListener('input', () => markField(field, status, false), { once: true });
}
