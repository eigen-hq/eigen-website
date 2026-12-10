/**
 * Warteliste (pages/Warteliste.astro): Plan aus dem Anker übernehmen (/warteliste#pro), Eintragen
 * prüfen, dann auf „Eingetragen“ wechseln, Grafik abspielen und im Hero „Early Access“ zu
 * „Vielen Dank“ drehen (slogan[data-done], HeroWords). Beim Schließen des Panels wieder zurück.
 * Am Dokument gelauscht, eingebunden von HeroLayout: Der Panel-Inhalt kommt bei nicht direkt
 * aufgerufenen Seiten erst beim Öffnen aus dem <template>, ein Skript darin liefe nie.
 * Noch kein Backend: Die Adresse wird hier nur geprüft, nicht gespeichert.
 */
import { onPage } from './page';
import { mailMotion, type MailMotion } from './mail-motion';
import { waitlistEmailKey, waitlistPath } from '../data/launch';

const root = document.documentElement;
const panelOf = () => document.querySelector<HTMLElement>(`[data-page-panel="${waitlistPath}"]`);
const sloganDone = (on: boolean) =>
	document.querySelectorAll<HTMLElement>('[data-slogan]').forEach((s) => s.toggleAttribute('data-done', on));

/** Gewählten Plan (html[data-plan], scripts/plan.ts) ins Formular übernehmen. */
function syncPlan() {
	const plan = root.dataset.plan || 'kostenlos';
	const input = panelOf()?.querySelector<HTMLInputElement>(`[data-waitlist-form] input[name="plan"][value="${plan}"]`);
	if (input) input.checked = true;
}

/** Mail-Adresse, die schon bei Anmelden oder Registrieren eingegeben war (scripts/auth.ts). */
function takeEmail() {
	const email = sessionStorage.getItem(waitlistEmailKey);
	if (!email) return;
	const input = panelOf()?.querySelector<HTMLInputElement>('[data-waitlist-form] input[type="email"]');
	if (!input) return;
	sessionStorage.removeItem(waitlistEmailKey);
	input.value = email;
}

let motion: MailMotion | null = null;

function show(view: 'form' | 'done') {
	const panel = panelOf();
	if (!panel) return;
	for (const el of panel.querySelectorAll<HTMLElement>('[data-waitlist-view]')) el.hidden = el.dataset.waitlistView !== view;
	if (view === 'done') {
		const svg = panel.querySelector<SVGSVGElement>('[data-mail-motion]');
		motion = svg ? mailMotion(svg) : null;
		motion?.play();
		panel.querySelector<HTMLElement>('[data-waitlist-done-title]')?.focus({ preventScroll: true });
	} else {
		motion?.stop();
		motion = null;
	}
	sloganDone(view === 'done');
}

onPage((signal) => {
	// Plan: nach dem Öffnen des Panels (Inhalt steht erst dann) und bei jedem Wechsel des Ankers.
	const planObserver = new MutationObserver(() => requestAnimationFrame(syncPlan));
	planObserver.observe(root, { attributes: true, attributeFilter: ['data-plan'] });
	const panel = panelOf();
	// Panel zu: nach dem Hinausfahren wieder Eintragen (und im Hero wieder „Early Access“).
	let resetTimer = 0;
	const openObserver = new MutationObserver(() => {
		clearTimeout(resetTimer);
		if (panel?.hasAttribute('data-open')) {
			requestAnimationFrame(() => (syncPlan(), takeEmail()));
			return;
		}
		resetTimer = window.setTimeout(() => {
			if (panel?.hasAttribute('data-open')) return;
			show('form');
			const form = panel?.querySelector<HTMLFormElement>('[data-waitlist-form]');
			form?.reset();
			syncPlan();
			const status = panel?.querySelector<HTMLElement>('[data-waitlist-status]');
			if (status) status.textContent = '';
		}, 600);
	});
	if (panel) openObserver.observe(panel, { attributes: true, attributeFilter: ['data-open'] });
	signal.addEventListener('abort', () => {
		planObserver.disconnect();
		openObserver.disconnect();
		clearTimeout(resetTimer);
		motion?.stop();
	});
	requestAnimationFrame(() => (syncPlan(), takeEmail()));

	// Plan gewählt: auch im Anker festhalten, damit Zurück/Vor und Neuladen ihn behalten.
	document.addEventListener(
		'change',
		(event) => {
			const input = event.target as HTMLInputElement | null;
			if (!input?.matches?.('[data-waitlist-form] input[name="plan"]')) return;
			if (input.value === 'kostenlos') delete root.dataset.plan;
			else root.dataset.plan = input.value;
			const hash = input.value === 'kostenlos' ? '' : `#${input.value}`;
			history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
		},
		{ signal },
	);

	// Eintragen. In der Capture-Phase: vor dem Router, der Formulare sonst selbst abschickt.
	document.addEventListener(
		'submit',
		(event) => {
			const form = (event.target as Element | null)?.closest?.<HTMLFormElement>('[data-waitlist-form]');
			if (!form) return;
			event.preventDefault();
			event.stopPropagation();
			const input = form.querySelector<HTMLInputElement>('input[type="email"]');
			const status = form.querySelector<HTMLElement>('[data-waitlist-status]');
			if (!input) return;
			const value = input.value.trim();
			const valid = value !== '' && input.checkValidity();
			if (status) {
				status.textContent = valid ? '' : 'Bitte eine gültige Mail-Adresse eingeben.';
				status.classList.toggle('is-error', !valid);
			}
			if (!valid) {
				input.focus();
				return;
			}
			const email = panelOf()?.querySelector<HTMLElement>('[data-waitlist-email]');
			if (email) email.textContent = value;
			show('done');
		},
		{ signal, capture: true },
	);
});
