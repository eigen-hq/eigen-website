/**
 * Anmelden und Registrieren (SignIn, AuthOptions): Rückmeldung auf Passkey-Knopf und Magic-Link-
 * Formular. Liegt nicht in den Komponenten selbst: Deren Inhalt steht bei nicht direkt
 * aufgerufenen Seiten im <template> des Panels (PagePanel), ein Skript darin liefe nie. Darum am
 * Dokument gelauscht, eingebunden von HeroLayout.
 */
import { markField } from './field';
import { onPage } from './page';
import { prelaunch, waitlistEmailKey, waitlistPath } from '../data/launch';

/** Vor dem Start: Anmelden und Registrieren sehen aus wie gebaut, jeder Klick darin führt zur
 *  Warteliste. Eine schon eingegebene Mail-Adresse und der gewählte Plan (#pro) gehen mit. */
const ACCOUNT_PANELS = '[data-page-panel="/signin"], [data-page-panel="/signup"]';
function toWaitlist(from: Element) {
	const email = from.closest(ACCOUNT_PANELS)?.querySelector<HTMLInputElement>('[data-magic-form] input[type="email"]')?.value.trim();
	if (email) sessionStorage.setItem(waitlistEmailKey, email);
	const plan = location.pathname === '/signup' ? document.documentElement.dataset.plan : undefined;
	// Über einen Link: HeroWords öffnet die Warteliste dann als Panel, ohne Neuladen.
	const link = document.createElement('a');
	link.href = plan ? `${waitlistPath}#${plan}` : waitlistPath;
	link.hidden = true;
	document.body.append(link);
	link.click();
	link.remove();
}

onPage((signal) => {
	if (prelaunch) {
		// Knöpfe (Passkey, Google/Microsoft/Apple, Absenden) und „Mit Eigen starten“; Links zur
		// anderen Seite, zu den AGB oder zum Plan wechseln bleiben, was sie sind.
		document.addEventListener(
			'click',
			(event) => {
				const hit = (event.target as Element | null)?.closest?.('button, a[href="#mail"]');
				if (!hit || !hit.closest(ACCOUNT_PANELS) || hit.closest('[data-page-close]')) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				toWaitlist(hit);
			},
			{ signal, capture: true },
		);
		document.addEventListener(
			'submit',
			(event) => {
				const form = (event.target as Element | null)?.closest?.<HTMLFormElement>('[data-magic-form]');
				if (!form) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				toWaitlist(form);
			},
			{ signal, capture: true },
		);
		return;
	}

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
			const wrong = !input.checkValidity();
			status.classList.toggle('is-error', wrong);
			markField(input, status, wrong);
			if (wrong) input.focus();
		},
		{ signal, capture: true },
	);
});
