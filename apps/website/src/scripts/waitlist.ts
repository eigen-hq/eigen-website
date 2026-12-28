/**
 * Warteliste (pages/Warteliste.astro): Plan aus dem Anker übernehmen (/warteliste#pro), Eintragen
 * prüfen, dann auf „Eingetragen“ wechseln, Grafik abspielen und im Hero „Early Access“ zu
 * „Vielen Dank“ drehen (slogan[data-done], HeroWords). Beim Schließen des Panels wieder zurück.
 * Am Dokument gelauscht, eingebunden von HeroLayout: Der Panel-Inhalt kommt bei nicht direkt
 * aufgerufenen Seiten erst beim Öffnen aus dem <template>, ein Skript darin liefe nie.
 * Aus den Links der Mail (der Server leitet dahin): Bestätigen → /warteliste?bestaetigt=<token>
 * (oder ?abgelaufen), „Eingetragen“ zeigt mit dem Schlüssel „Austragen“ in der Fußzeile des Panels;
 * Abmelden → /warteliste?austragen=<token>: Die Seite löscht gleich beim Laden (POST, Virenscanner rufen den Link nur ab und führen kein Skript aus) und zeigt „Ausgetragen“; schlägt
 * das fehl, „Nicht ausgetragen“ mit dem Grund und einem Knopf für den nächsten Versuch.
 * Eintragen geht an die API der Website (apps/server, POST /api/waitlist): Sie speichert Adresse
 * und Plan und schickt einen Bestätigungslink (Double-Opt-in). Erst wenn sie das bestätigt, zeigt
 * die Seite „Eingetragen“. Ohne erreichbare API sagt die Statuszeile das, es wird nichts vorgetäuscht.
 */
import { markField } from './field';
import { onPage } from './page';
import { mailMotion, type MailMotion } from './mail-motion';
import { waitlistEmailKey, waitlistPath } from '../data/launch';
import { apiBase } from '../data/api';
import { lang } from '../data/lang';
import { contactEmail } from '../data/contact';
import { track, trackOnce } from './analytics';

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
	// Umami zählt den Seitenaufruf erst nach 300 ms: der Anfang muss danach kommen, sonst reißt der Trichter.
	setTimeout(() => trackOnce('waitlist', 'waitlist_start'), 500);
}

let motion: MailMotion | null = null;

type View = 'form' | 'done' | 'confirmed' | 'expired' | 'leave' | 'left';

function show(view: View) {
	const panel = panelOf();
	if (!panel) return;
	for (const el of panel.querySelectorAll<HTMLElement>('[data-waitlist-view]')) el.hidden = el.dataset.waitlistView !== view;
	if (view === 'done') {
		const svg = panel.querySelector<SVGSVGElement>('[data-mail-motion]');
		motion = svg ? mailMotion(svg) : null;
		motion?.play();
		panel.querySelector<HTMLElement>('[data-waitlist-done-title]')?.focus({ preventScroll: true });
	} else {
		if (view !== 'form')
			panel
				.querySelector<HTMLElement>(`[data-waitlist-view="${view}"] [data-waitlist-view-title]`)
				?.focus({ preventScroll: true });
		motion?.stop();
		motion = null;
	}
	sloganDone(view === 'done' || view === 'confirmed');
}

/** Fehlertexte der Statuszeile je Antwort der API. */
const failure = (status: number) =>
	status === 400
		? 'Bitte eine gültige Mail-Adresse eingeben.'
		: status === 429
			? 'Gerade zu viele Versuche. Bitte in ein paar Minuten noch einmal.'
			: `Die Warteliste ist gerade nicht erreichbar. Bitte später noch einmal versuchen oder an ${contactEmail} schreiben.`;

let busy = false;

/** Ansicht aus dem Link der Mail (Bestätigen, Abmelden); Abmelden trägt gleich aus. */
let leaveToken = '';
function fromLink() {
	const params = new URLSearchParams(location.search);
	const token = params.get('austragen');
	if (token) {
		setLeaveToken(token);
		show('left');
		void leave();
		return;
	}
	const view = (['bestaetigt', 'abgelaufen', 'ausgetragen'] as const).find((key) => params.has(key));
	if (view) {
		const result = view === 'bestaetigt' ? 'confirmed' : view === 'abgelaufen' ? 'expired' : 'left';
		show(result);
		track('waitlist_link', { result });
	}
	// Bestätigt mit Schlüssel: Link zum Austragen zeigen (trägt beim Klick gleich aus).
	const confirmed = view === 'bestaetigt' ? (params.get('bestaetigt') ?? '') : '';
	setLeaveToken(/^[0-9a-f-]{36}$/.test(confirmed) ? confirmed : '', view === 'bestaetigt');
}

/** Schlüssel zum Austragen; mit inFooter zeigt die Fußzeile des Panels „Austragen“ (PagePanel,
 *  über html[data-waitlist-leave]). */
function setLeaveToken(token: string, inFooter = false) {
	leaveToken = token;
	root.toggleAttribute('data-waitlist-leave', Boolean(token) && inFooter);
}
const dropQuery = () => history.replaceState(history.state, '', `${location.pathname}${location.hash}`);

/** Austragen (POST); nur wenn es fehlschlägt, „Nicht ausgetragen“ mit Grund und Knopf. */
async function leave(button?: HTMLButtonElement) {
	if (busy || !leaveToken) return;
	busy = true;
	if (button) button.disabled = true;
	const status = panelOf()?.querySelector<HTMLElement>('[data-waitlist-leave-status]');
	let code = 0;
	try {
		const res = await fetch(`${apiBase}/api/waitlist/leave?t=${encodeURIComponent(leaveToken)}`, {
			method: 'POST',
			headers: { Accept: 'application/json' },
		});
		code = res.status;
	} catch {
		code = 0;
	}
	busy = false;
	if (button) button.disabled = false;
	if (code >= 200 && code < 300) {
		setLeaveToken('');
		dropQuery();
		show('left');
		track('waitlist_link', { result: 'left' });
		return;
	}
	show('leave');
	track('waitlist_link', { result: 'leave_failed' });
	// Dort steht der Knopf für den nächsten Versuch, der Link in der Fußzeile wäre doppelt.
	root.removeAttribute('data-waitlist-leave');
	if (status) {
		status.textContent =
			code === 400
				? 'Der Link ist unvollständig. Bitte den ganzen Link aus der Mail öffnen.'
				: `Die Warteliste ist gerade nicht erreichbar. Bitte später noch einmal versuchen oder an ${contactEmail} schreiben.`;
		status.classList.add('is-error');
	}
}

async function join(form: HTMLFormElement, value: string) {
	if (busy) return;
	busy = true;
	const status = form.querySelector<HTMLElement>('[data-waitlist-status]');
	const button = form.querySelector<HTMLButtonElement>('button[type="submit"], button:not([type])');
	const plan = form.querySelector<HTMLInputElement>('input[name="plan"]:checked')?.value ?? 'kostenlos';
	if (button) button.disabled = true;
	form.setAttribute('aria-busy', 'true');
	// Passwort-Manager füllen das Feld per Skript, das zählt analytics.ts nicht als Eingabe.
	trackOnce('waitlist', 'waitlist_start');
	track('waitlist_submit', { plan });
	let code = 0;
	try {
		const res = await fetch(`${apiBase}/api/waitlist`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: value, plan, lang }),
		});
		code = res.status;
	} catch {
		code = 0;
	}
	busy = false;
	if (button) button.disabled = false;
	form.removeAttribute('aria-busy');
	if (code >= 200 && code < 300) {
		const email = panelOf()?.querySelector<HTMLElement>('[data-waitlist-email]');
		if (email) email.textContent = value;
		show('done');
		track('waitlist_joined', { plan });
		return;
	}
	if (status) {
		status.textContent = failure(code);
		status.classList.add('is-error');
	}
	track('waitlist_error', { reason: code === 400 ? 'invalid' : code === 429 ? 'rate_limit' : 'unavailable' });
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
			if (location.search) dropQuery();
			setLeaveToken('');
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
		// Seite verlassen: „Austragen“ nicht in die Fußzeile der nächsten Seite mitnehmen.
		setLeaveToken('');
	});
	requestAnimationFrame(() => (syncPlan(), takeEmail(), fromLink()));

	// Austragen noch einmal versuchen; „Wieder eintragen“ zurück zum Formular, ohne die Seite zu verlassen.
	document.addEventListener(
		'click',
		(event) => {
			const target = event.target as Element | null;
			const button = target?.closest?.<HTMLButtonElement>('[data-waitlist-leave]');
			if (button) {
				void leave(button);
				return;
			}
			if (target?.closest?.('[data-waitlist-unsubscribe]')) {
				event.preventDefault();
				event.stopPropagation();
				void leave();
				return;
			}
			if (!target?.closest?.('[data-waitlist-again]')) return;
			event.preventDefault();
			event.stopPropagation();
			dropQuery();
			show('form');
		},
		{ signal, capture: true },
	);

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
			markField(input, status, !valid);
			if (!valid) {
				input.focus();
				track('waitlist_error', { reason: 'invalid' });
				return;
			}
			void join(form, value);
		},
		{ signal, capture: true },
	);
});
