/**
 * Anmelden und Registrieren (SignIn, AuthOptions): Rückmeldung auf Passkey-Knopf und Magic-Link-
 * Formular. Liegt nicht in den Komponenten selbst: Deren Inhalt steht bei nicht direkt
 * aufgerufenen Seiten im <template> des Panels (PagePanel), ein Skript darin liefe nie. Darum am
 * Dokument gelauscht, eingebunden von HeroLayout.
 */
import { onPage } from './page';

onPage((signal) => {
	// Noch kein Backend: nur prüfen, ob der Browser Passkeys kann, und Rückmeldung geben.
	document.addEventListener(
		'click',
		(event) => {
			const button = (event.target as Element | null)?.closest?.('[data-passkey]');
			const status = button?.parentElement?.querySelector<HTMLElement>('[data-passkey-status]');
			if (!status) return;
			status.textContent =
				'PublicKeyCredential' in window
					? 'Danke! Die Anmeldung mit Passkey folgt, sobald die Anmeldung live ist.'
					: 'Dieser Browser unterstützt keine Passkeys – nutze einen der Wege unten.';
		},
		{ signal },
	);

	// Noch kein Backend: nur Eingabe prüfen und Rückmeldung geben, je Formular (Anmelden und
	// Registrieren liegen beide auf der Seite). In der Capture-Phase: vor dem Router, der Formulare
	// sonst selbst abschickt und die Seite neu aufbaut.
	document.addEventListener(
		'submit',
		(event) => {
			const form = (event.target as Element | null)?.closest?.<HTMLFormElement>('[data-magic-form]');
			if (!form) return;
			event.preventDefault();
			const status = form.parentElement?.querySelector<HTMLElement>('[data-magic-status]');
			const input = form.querySelector('input');
			if (!input || !status) return;
			status.textContent = input.checkValidity()
				? 'Danke! Der Magic-Link folgt, sobald die Anmeldung live ist.'
				: 'Bitte gib eine gültige E-Mail-Adresse ein.';
			status.classList.toggle('is-error', !input.checkValidity());
		},
		{ signal, capture: true },
	);
});
