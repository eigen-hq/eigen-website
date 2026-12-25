/**
 * Kontakt (pages/Kontakt.astro): Sprechen wie in einem Sprachmodus. Zustände am Formular
 * (data-state): idle → live → review. Beim Sprechen kommen LiveEvents (data/contact.ts) aus der
 * Sitzung (contact-session.ts): Mitschrift Wort für Wort, Zusammenfassung Punkt für Punkt,
 * Antworten aus der FAQ (contact-answers.ts). Neue Punkte und Antworten tippt eine kleine
 * Schreibmaschine nacheinander ein, das Maskottchen (contact-mascot.ts) fliegt jeweils hin.
 * Fertig: Zusammenfassung wird die Nachricht in der Box, man liest drüber und sendet.
 *
 * Am Dokument gelauscht, eingebunden von HeroLayout: Der Panel-Inhalt kommt bei nicht direkt
 * aufgerufenen Seiten erst beim Öffnen aus dem <template>, ein Skript darin liefe nie.
 * Mikro, Sitzung, Schreibmaschine und Maskottchen hören auf bei Fertig, nach der Höchstdauer,
 * beim Schließen des Panels und beim Seitenwechsel.
 */
import { markField } from './field';
import { onPage } from './page';
import { track, trackOnce } from './analytics';
import type { answerFor as AnswerFor } from './contact-answers';
import { mascot as createMascot, type Mascot, type Mood, type Spot } from './contact-mascot';
import type GetCaretCoordinates from 'textarea-caret';
import type { Reactor, heard as Heard } from './contact-reactions';
import { sessionFactory, voiceAvailable, type LiveSession } from './contact-session';
import { contactEmail, maxRecordSeconds, sendUrl, type LiveEvent } from '../data/contact';

const root = document.documentElement;
const PANEL = '[data-page-panel="/ueber-uns"]';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Der ClientRouter tauscht beim Seitenwechsel die Attribute von <html>: jedes Mal neu setzen.
const applyVoice = () => root.toggleAttribute('data-voice', voiceAvailable);
applyVoice();
document.addEventListener('astro:after-swap', applyVoice);

type State = 'idle' | 'live' | 'review';

/** Kapitel im offenen Panel, mit seinem Maskottchen. */
interface View {
	chapter: HTMLElement;
	form: HTMLFormElement;
	mascot: Mascot | null;
	resize: ResizeObserver;
}

/** Laufendes Sprechen: alles, was beim Aufhören wieder frei werden muss. */
interface Live {
	view: View;
	stream: MediaStream;
	audio: AudioContext;
	session: LiveSession;
	frame: number;
	/** Höchstdauer: läuft nur, solange nicht pausiert (auch im Hintergrund-Tab, anders als rAF). */
	timeout: number;
	level: number;
	ended: boolean;
	/** Angehalten: Mikro stumm, Zeit steht, Sitzung pausiert. */
	paused: boolean;
	/** Gesprochene Zeit in Sekunden bis zur letzten Pause; dazu die Zeit seit `since`. */
	spent: number;
	since: number;
}

/** Gesprochene Zeit gerade (Uhrzeit statt rAF, zählt auch im Hintergrund-Tab richtig). */
const spentNow = (s: Live) => s.spent + (s.paused ? 0 : (performance.now() - s.since) / 1000);

/** Ein Text, der gerade Zeichen für Zeichen erscheint. */
interface Job {
	el: HTMLElement;
	text: string;
	i: number;
}

let view: View | null = null;
let live: Live | null = null;
let queue: Job[] = [];
let typing = 0;
const answered = new Set<string>();
/**
 * Fassung der Sitzung, die zuletzt ins Feld kam (so, wie die Sitzung sie geschickt hat). Kommt
 * eine neue, wird nur der Unterschied ins Feld übertragen: Eigene Änderungen bleiben stehen.
 */
let inserted = '';
/** Wie viele Punkte die Zusammenfassung da hatte (Notlösung: nur neue Punkte unten dazu). */
let insertedCount = 0;
/** Ausformulierte Nachricht aus der Sitzung (LiveEvent `message`); leer: Punkte stattdessen. */
let message = '';
/** Zusammenfassung bisher (aus `summary`, nicht aus der Liste, die noch getippt wird). */
let summary: string[] = [];
/** Neue Fassung angekündigt: einmal ins Feld, auch wenn Punkte und Nachricht zugleich kommen. */
let draftQueued = false;
/** Antwort, die das Maskottchen gerade bringt. */
let errand: { el: HTMLElement } | null = null;
/** Antworten der Reihe nach bringen; neue Zählung bricht offene Gänge ab (Fertig, Abbruch). */
let errands: Promise<void> = Promise.resolve();
let errandRun = 0;
/** Gerade beim Starten (Mikro-Freigabe offen): verhindert doppeltes Starten. */
let starting = false;
/** Antworten aus der FAQ, erst beim ersten Sprechen geladen (bringt die ganze FAQ mit). */
let answerFor: typeof AnswerFor | null = null;
/** Schreibmarke messen, mit den Reaktionen nachgeladen; vorher schaut es nur geradeaus. */
let getCaret: typeof GetCaretCoordinates | null = null;

const $ = <T extends Element = HTMLElement>(sel: string, scope: ParentNode | undefined = view?.form) =>
	scope?.querySelector<T>(sel) ?? null;
const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function setStatus(text: string, error = false) {
	const status = $('[data-contact-status]');
	if (!status) return;
	status.textContent = text;
	status.classList.toggle('is-error', error);
}

const announce = (text: string) => {
	const el = $('[data-contact-announce]');
	if (el) el.textContent = text;
};

/** Senden erst mit Nachricht, beim Sprechen nicht (dort erst Fertig). */
function syncSend(form: HTMLFormElement) {
	const send = form.querySelector<HTMLButtonElement>('.send');
	if (send) send.disabled = !form.hasAttribute('data-filled') || form.dataset.state === 'live';
}

/** Feld mit dem Text mitwachsen lassen; Mail und Senden aus dem Grau holen, sobald Text drin ist. */
function markFilled(form: HTMLFormElement) {
	const field = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	const filled = !!field?.value.trim();
	form.toggleAttribute('data-filled', filled);
	syncSend(form);
	if (!field) return;
	field.style.height = '';
	if (filled) field.style.height = `${field.scrollHeight + 2}px`;
}

// ---------- Maskottchen: wohin, wie gelaunt ----------

/** Worüber die Maus gerade ist: Erzählen oder Schreiben. */
let hover: 'talk' | 'write' | null = null;

/**
 * Was getippt wird → Reaktion des Maskottchens (deterministisch, siehe contact-reactions.ts).
 * Erst geladen, wenn jemand ins Feld klickt: die Smiley- und Emoji-Listen kommen sonst auf
 * jeder Seite mit.
 */
let reactor: Reactor | null = null;
/** Dasselbe fürs Gesprochene: je fertigem Satz höchstens eine Reaktion. */
let heard: typeof Heard | null = null;
let reactions: Promise<void> | null = null;
/** Reaktionen laden (erster Fokus aufs Feld oder erstes Sprechen). */
function loadReactions() {
	reactions ??= Promise.all([import('./contact-reactions'), import('textarea-caret')])
		.then(([mod, caret]) => {
			getCaret ??= caret.default;
			reactor ??= new mod.Reactor();
			heard ??= mod.heard;
		})
		// Nicht geladen (offline): Tippen und Sprechen gehen trotzdem, nur ohne Reaktionen.
		.catch(() => {
			reactions = null;
		});
	return reactions;
}
function loadReactor(field: HTMLTextAreaElement) {
	if (reactor) return reactor.reset(field.value);
	loadReactions()?.then(() => reactor?.reset(field.value));
}
/** Letzter Anschlag: nach einer Pause schaut es vom Text hoch zu dir. */
let typedAt = 0;
let pauseTimer = 0;
const PAUSE = 2500;

/** Schreibmarke in Pixeln (Bildschirm), Mitte der Zeile; gemessen mit textarea-caret. */
function caretPoint(field: HTMLTextAreaElement) {
	if (!getCaret) return null;
	const c = getCaret(field, field.selectionEnd ?? field.value.length);
	const r = field.getBoundingClientRect();
	return { x: r.left + c.left - field.scrollLeft, y: r.top + c.top - field.scrollTop + c.height / 2 };
}

/**
 * Blick und Haltung beim Mitlesen: Richtung vom Maskottchen (Mitte von `from`) zur
 * Schreibmarke. look -1…1 je Achse, shift = wie weit es sich hinbewegt (Pixel), turn = Neigung.
 */
function readLook(field: HTMLTextAreaElement | null, from?: Element | null) {
	const c = field && from ? caretPoint(field) : null;
	if (!c || !from) return { look: { x: 0, y: 1 }, shift: { x: 0, y: 0 }, turn: 0 };
	const r = from.getBoundingClientRect();
	const dx = c.x - (r.left + r.width / 2);
	const dy = c.y - (r.top + r.height / 2);
	const clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));
	return {
		look: { x: clamp(dx / 180, 1), y: clamp(dy / 140, 1) },
		shift: { x: clamp(dx * 0.35, 90), y: clamp(dy * 0.08, 14) },
		turn: clamp(dx / 22, 12),
	};
}

/** Ziel relativ zum Kapitel (dort liegt das Maskottchen absolut). */
function spotOf(rect: DOMRect, size: number, dx = 0, dy = 0): Spot | null {
	if (!view || (!rect.width && !rect.height)) return null;
	const base = view.chapter.getBoundingClientRect();
	return { x: rect.left - base.left + dx, y: rect.top - base.top + dy, size };
}

function place(instant = false) {
	if (!view?.mascot) return;
	const state = view.form.dataset.state as State;
	const m = view.mascot;
	let spot: Spot | null = null;
	const mood: Partial<Mood> = { level: live?.level ?? 0, writing: false, look: { x: 0, y: 0 }, turn: 0 };

	const field = view.form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	if (state === 'idle') {
		const home = $('[data-mascot-spot="home"]');
		if (home) spot = spotOf(home.getBoundingClientRect(), home.offsetWidth);
		// Schreiben (Fokus, Text drin oder Maus drüber): liest mit. Erzählen: hört zu.
		const writing = hover === 'write' || !!view.form.querySelector('.write:focus-within') || !!field?.value.trim();
		const talking = hover === 'talk';
		const paused = !!field?.value.trim() && performance.now() - typedAt > PAUSE;
		if (writing && hover !== 'talk') {
			// Liest an der Schreibmarke mit: Augen, Kopf und ganzer Körper gehen hin.
			// Pause: kommt zurück in die Mitte und schaut hoch zu dir.
			const focused = !!field && document.activeElement === field;
			const at = readLook(field, home);
			if (paused || !focused) Object.assign(mood, { face: 1, read: 1, look: { x: 0, y: paused ? 0.1 : 1 } });
			else {
				Object.assign(mood, { face: 1, read: 1, look: at.look, turn: at.turn });
				if (spot) {
					spot.x += at.shift.x;
					spot.y += at.shift.y;
				}
			}
		}
		else if (talking) Object.assign(mood, { face: 1, read: 0, look: { x: 0, y: 1 } });
		// In Ruhe: schon als Gesicht (gedreht), schaut freundlich hoch.
		else Object.assign(mood, { face: 1, read: 0, look: { x: 0, y: 0.1 } });
	} else if (state === 'live') {
		if (errand?.el.isConnected) {
			// Bringt eine Antwort: fliegt oben rechts an ihren Platz, dort geht sie auf.
			const r = errand.el.getBoundingClientRect();
			spot = spotOf(r, 40, r.width - 40 - 14, -22);
			Object.assign(mood, { face: 1, read: 0, look: { x: -0.2, y: 0.8 } });
		} else {
			// Sitzt fest oben rechts an der Zusammenfassung. Entsteht gerade ein Punkt, wippt es und
			// schaut darauf; sonst hört es zu und schaut auf die Mitschrift.
			const card = $('.summary');
			if (card) {
				const r = card.getBoundingClientRect();
				spot = spotOf(r, 48, r.width - 48 - 16, -20);
			}
			const writing = !!queue[0]?.el.isConnected;
			// Pause: schaut hoch zu dir und wartet.
			Object.assign(mood, { face: 1, read: 0, writing, look: live?.paused ? { x: 0, y: 0.1 } : { x: -0.3, y: 1 } });
		}
	} else {
		const seat = $('[data-mascot-spot="review"]');
		if (seat) spot = spotOf(seat.getBoundingClientRect(), seat.offsetWidth);
		// Prüfen: liest die Nachricht mit.
		const at = field && document.activeElement === field ? readLook(field, seat) : null;
		Object.assign(mood, { face: 1, read: 1, look: at?.look ?? { x: -0.5, y: 0.8 }, turn: at?.turn ?? 0 });
	}
	m.mood(mood);
	if (spot) m.go(spot, instant);
}

// ---------- Schreibmaschine ----------

function enqueue(el: HTMLElement, text: string) {
	if (reduce()) {
		el.textContent = text;
		return;
	}
	queue.push({ el, text, i: 0 });
	if (!typing) typing = window.setInterval(typeStep, 24);
	place();
}

function typeStep() {
	const job = queue[0];
	if (!job) {
		clearInterval(typing);
		typing = 0;
		place();
		return;
	}
	// Erst hinfliegen lassen, dann schreiben (die ersten Schritte ohne Zeichen).
	job.i += 1;
	const shown = Math.max(0, job.i - 8);
	job.el.textContent = job.text.slice(0, shown);
	if (shown >= job.text.length) queue.shift();
	place();
}

/** Alles sofort fertig schreiben (Fertig, Abbruch). */
function flushTyping() {
	for (const job of queue) job.el.textContent = job.text;
	queue = [];
	clearInterval(typing);
	typing = 0;
}

// ---------- Antworten bringen ----------

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Karte erscheinen lassen: geht von oben rechts auf, wo das Maskottchen sie ablegt. */
function reveal(card: HTMLElement) {
	if (!card.classList.contains('is-waiting')) return;
	card.classList.remove('is-waiting');
	card.classList.add('is-arriving');
}

/** Hinfliegen, Antwort aufgehen lassen, kurz freuen, zurück an den Platz. */
async function bring(card: HTMLElement, run: number) {
	if (run !== errandRun || !card.isConnected) return;
	if (!view?.mascot || reduce()) return reveal(card);
	errand = { el: card };
	place();
	await wait(650);
	if (run !== errandRun) return;
	reveal(card);
	view?.mascot?.react('deliver');
	place();
	await wait(700);
	if (run !== errandRun) return;
	errand = null;
	place();
}

/** Alle offenen Antworten gleich zeigen, Maskottchen zurück (Fertig, Abbruch, Seitenwechsel). */
function flushErrands() {
	errandRun++;
	errand = null;
	errands = Promise.resolve();
	view?.form.querySelectorAll<HTMLElement>('.answer.is-waiting').forEach(reveal);
}

// ---------- Nachricht im Feld ----------

const bullet = (p: string) => `– ${p}`;

/**
 * Unterschied zweier Fassungen der Sitzung (`from` → `to`) im Feld nachziehen, auch wenn darin
 * schon geändert wurde: die geänderte Stelle samt etwas Text davor und/oder danach im Feld
 * suchen (eindeutig) und nur dort ersetzen. Schreibmarke und Auswahl bleiben ('preserve').
 */
function patchField(field: HTMLTextAreaElement, from: string, to: string) {
	let p = 0;
	while (p < from.length && p < to.length && from[p] === to[p]) p++;
	let s = 0;
	while (s < from.length - p && s < to.length - p && from[from.length - 1 - s] === to[to.length - 1 - s]) s++;
	const removed = from.slice(p, from.length - s);
	const added = to.slice(p, to.length - s);
	// Erst mit Text davor und danach, dann nur mit einer Seite (falls genau dort geändert wurde).
	const tries: [number, number][] = [[40, 40], [16, 16], [6, 6], [0, 40], [0, 16], [40, 0], [16, 0]];
	for (const [kb, ka] of tries) {
		const before = from.slice(Math.max(0, p - kb), p);
		const after = from.slice(from.length - s, from.length - s + ka);
		const needle = before + removed + after;
		if (!needle) continue;
		const at = field.value.indexOf(needle);
		if (at < 0 || field.value.indexOf(needle, at + 1) >= 0) continue;
		const start = at + before.length;
		field.setRangeText(added, start, start + removed.length, 'preserve');
		return true;
	}
	return false;
}

/** Neueste Fassung der Sitzung ins Feld (ausformuliert, sonst die Punkte). */
function applyDraft() {
	draftQueued = false;
	const field = $<HTMLTextAreaElement>('[data-contact-message]');
	if (!view || !field) return;
	const draft = message.trim() || summary.map(bullet).join('\n');
	if (!draft || draft === inserted) return;
	const value = field.value;
	if (!inserted) {
		// Erste Fassung: ins leere Feld, sonst unter das schon Geschriebene.
		const end = value.trimEnd().length;
		field.setRangeText(end ? `\n\n${draft}` : draft, end, value.length, 'preserve');
	} else if (value.includes(inserted)) {
		// Nichts daran geändert: ganz ersetzen.
		const at = value.indexOf(inserted);
		field.setRangeText(draft, at, at + inserted.length, 'preserve');
	} else if (!patchField(field, inserted, draft)) {
		// Zu viel umgeschrieben, die Stelle ist nicht mehr zu finden: neue Punkte unten dazu.
		const fresh = summary.slice(insertedCount).map(bullet).join('\n');
		const end = field.value.trimEnd().length;
		if (fresh) field.setRangeText(`\n\n${fresh}`, end, field.value.length, 'preserve');
	}
	inserted = draft;
	insertedCount = summary.length;
	markFilled(view.form);
	// Feld scrollt (Desktop, lange Nachricht): ohne Fokus mitlaufen lassen, damit Neues zu sehen ist.
	if (document.activeElement !== field) field.scrollTop = field.scrollHeight;
	// Reaktionen: der neue Text ist nicht getippt, darauf nicht reagieren.
	reactor?.reset(field.value);
}

function queueDraft() {
	if (draftQueued) return;
	draftQueued = true;
	queueMicrotask(applyDraft);
}

// ---------- Ereignisse der Sitzung ----------

function onEvent(event: LiveEvent) {
	if (!view) return;
	if (event.type === 'partial') {
		const saying = $('[data-contact-saying]');
		if (saying) saying.textContent = event.text;
	} else if (event.type === 'final') {
		const said = $('[data-contact-said]');
		if (said) said.textContent = `${said.textContent ? `${said.textContent} ` : ''}${event.text}`;
		// Reagiert aufs Gesagte wie aufs Getippte (Gruß, Frage, Dank …).
		const kind = heard?.(event.text);
		if (kind) view.mascot?.react(kind);
		const answer = answerFor?.(event.text, answered);
		if (answer) onEvent(answer);
		// Wie ein Chat: die Mitschrift bleibt über der Leiste im Blick.
		$('.transcript')?.scrollIntoView({ block: 'nearest', behavior: reduce() ? 'auto' : 'smooth' });
	} else if (event.type === 'summary') {
		summary = [...event.points];
		queueDraft();
		const list = $('[data-contact-points]');
		if (!list) return;
		event.points.forEach((point, k) => {
			let li = list.children[k] as HTMLElement | undefined;
			if (!li) {
				li = document.createElement('li');
				list.append(li);
				enqueue(li, point);
			} else {
				// Punkt nachträglich geändert: auch wenn er gerade noch getippt wird.
				const job = queue.find((j) => j.el === li);
				if (job) job.text = point;
				else if (li.textContent !== point) li.textContent = point;
			}
		});
	} else if (event.type === 'message') {
		message = event.text;
		queueDraft();
	} else if (event.type === 'note') {
		setStatus(event.text);
	} else if (event.type === 'answer') {
		if (answered.has(event.question)) return;
		answered.add(event.question);
		const box = $('[data-contact-answers]');
		if (!box) return;
		const card = document.createElement('div');
		card.className = 'answer';
		const q = document.createElement('p');
		q.className = 'answer-q';
		q.textContent = `Gefragt: ${event.question}`;
		const a = document.createElement('p');
		a.className = 'answer-a';
		const src = document.createElement('p');
		src.className = 'answer-src';
		src.append('Aus den ');
		const link = document.createElement('a');
		link.href = event.href ?? '/faq';
		link.textContent = 'FAQ';
		src.append(link);
		a.textContent = event.answer;
		card.append(q, a, src);
		// Steht schon an ihrem Platz, aber unsichtbar: Das Maskottchen bringt sie hin.
		card.classList.add('is-waiting');
		box.append(card);
		const run = errandRun;
		errands = errands.then(() => bring(card, run));
		announce(`Antwort aus den FAQ zu: ${event.question}`);
	}
}

// ---------- Sprechen ----------

function setState(state: State) {
	if (!view) return;
	view.form.dataset.state = state;
	syncSend(view.form);
	// Erst nach dem Umbau messen, dann noch einmal nach dem Hereinblenden.
	requestAnimationFrame(() => place());
	setTimeout(() => place(), 520);
}

async function startLive() {
	// Doppelklick oder Klick, während die Mikro-Freigabe noch offen ist: nur einmal starten.
	if (!view || live || starting) return;
	starting = true;
	try {
		await beginLive(view);
	} catch (error) {
		// Nicht stumm scheitern (z. B. Modul lädt nicht, Audio geht nicht): sagen, was geht.
		console.error(error);
		setStatus('Die Spracheingabe ließ sich nicht starten. Die Nachricht lässt sich auch schreiben.', true);
	} finally {
		starting = false;
	}
}

async function beginLive(v: View) {
	const [factory, answers] = await Promise.all([sessionFactory(), import('./contact-answers').catch(() => null)]);
	if (!factory) return;
	answerFor ??= answers?.answerFor ?? null;
	loadReactions();
	let stream: MediaStream;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	} catch {
		setStatus('Kein Zugriff auf das Mikrofon. Die Nachricht lässt sich auch schreiben.', true);
		return;
	}
	// Panel inzwischen zu oder Seite gewechselt: gleich wieder freigeben.
	if (view !== v || live || !v.form.isConnected || !v.form.closest(`${PANEL}[data-open]`)) {
		stream.getTracks().forEach((t) => t.stop());
		return;
	}

	// Weiter erzählen (nach Fertig): Zusammenfassung und Mitschrift bleiben, es geht dort weiter.
	// Neuer Anfang: beides leer. Antworten bleiben immer.
	const list = $('[data-contact-points]');
	const continuing = v.form.dataset.state === 'review' && !!list?.children.length;
	if (!continuing) {
		for (const sel of ['[data-contact-points]', '[data-contact-said]']) {
			const el = $(sel);
			if (el) el.textContent = '';
		}
		inserted = '';
		insertedCount = 0;
		message = '';
		summary = [];
	}
	const saying = $('[data-contact-saying]');
	if (saying) saying.textContent = '';
	const context = {
		points: continuing ? [...summary] : [],
		said: $('[data-contact-said]')?.textContent ?? '',
		message,
	};
	setStatus('');

	const audio = new AudioContext();
	const analyser = audio.createAnalyser();
	analyser.fftSize = 1024;
	audio.createMediaStreamSource(stream).connect(analyser);

	// Die Sitzung liest Pegel und meldet Ereignisse erst später, dann steht `state` schon.
	let state!: Live;
	const session = factory({
		stream,
		context,
		level: () => (state.paused ? 0 : state.level),
		emit: (e) => live === state && onEvent(e),
		fail: () => live === state && failLive(),
	});
	state = { view: v, stream, audio, session, frame: 0, timeout: 0, level: 0, ended: false, paused: false, spent: 0, since: performance.now() };
	live = state;
	setPaused(state, false);
	setState('live');
	trackOnce('contact-voice', 'contact_start', { mode: 'voice' });
	// Fokus war auf dem Knopf, der jetzt verschwindet: auf „Fertig“ setzen.
	if (v.form.contains(document.activeElement) || document.activeElement === document.body)
		$<HTMLButtonElement>('[data-contact-done]', v.form)?.focus({ preventScroll: true });
	announce(continuing ? 'Hört wieder zu. Die Zusammenfassung geht weiter.' : 'Hört zu. Die Zusammenfassung entsteht beim Sprechen.');
	runLevel(state, analyser);
}

/** Pegel: Balken in der Leiste, Augen des Maskottchens, Zeit. */
function runLevel(state: Live, analyser: AnalyserNode) {
	const bars = [...state.view.form.querySelectorAll<HTMLElement>('[data-contact-level] span')];
	const time = $('[data-contact-time]', state.view.form);
	const data = new Uint8Array(analyser.fftSize);
	const values = bars.map(() => 0);
	let lastBar = 0;
	let lastMood = 0;
	const tick = (now: number) => {
		if (live !== state) return;
		analyser.getByteTimeDomainData(data);
		let sum = 0;
		for (const v of data) sum += ((v - 128) / 128) ** 2;
		// Pause: Mikro ist stumm, Pegel fällt auf null, Zeit bleibt stehen.
		const target = state.paused ? 0 : Math.min(1, Math.sqrt(sum / data.length) * 5);
		state.level += (target - state.level) * (target > state.level ? 0.5 : 0.12);
		if (time) time.textContent = formatTime(spentNow(state));
		if (now - lastBar > 60) {
			lastBar = now;
			values.shift();
			values.push(state.level);
			bars.forEach((bar, i) => bar.style.setProperty('--v', values[i].toFixed(3)));
		}
		if (now - lastMood > 50) {
			lastMood = now;
			state.view.mascot?.mood({ level: state.level });
		}
		state.frame = requestAnimationFrame(tick);
	};
	state.frame = requestAnimationFrame(tick);
}

/** Pause an/aus: Mikro stumm, Sitzung angehalten, Knopf und Maskottchen zeigen es. */
function setPaused(state: Live, paused: boolean) {
	// Zeit festhalten und die Höchstdauer nur laufen lassen, solange gesprochen wird.
	state.spent = spentNow(state);
	state.since = performance.now();
	state.paused = paused;
	clearTimeout(state.timeout);
	if (!paused) state.timeout = window.setTimeout(() => finishLive(), Math.max(0, maxRecordSeconds - state.spent) * 1000);
	state.stream.getAudioTracks().forEach((t) => (t.enabled = !paused));
	if (paused) state.session.pause();
	else state.session.resume();
	const form = state.view.form;
	form.toggleAttribute('data-paused', paused);
	const btn = $('[data-contact-pause]', form);
	if (btn) {
		// Name wechselt mit (kein aria-pressed dazu, sonst hieße es „Weiter, gedrückt“).
		const label = btn.querySelector('.bar-label');
		if (label) label.textContent = paused ? 'Weiter' : 'Pause';
		btn.setAttribute('aria-label', paused ? 'Weiter' : 'Pause');
	}
	place();
}

function togglePause() {
	const state = live;
	if (!state || state.ended) return;
	setPaused(state, !state.paused);
	announce(state.paused ? 'Pausiert. Das Mikrofon ist stumm.' : 'Hört wieder zu.');
}

/** Mikro und Pegel frei; die Sitzung macht der Aufrufer zu. */
function release(state: Live) {
	state.ended = true;
	cancelAnimationFrame(state.frame);
	clearTimeout(state.timeout);
	state.stream.getTracks().forEach((t) => t.stop());
	state.audio.close().catch(() => {});
	state.view.form.querySelectorAll<HTMLElement>('[data-contact-level] span').forEach((b) => b.style.removeProperty('--v'));
	state.view.mascot?.mood({ level: 0 });
	state.view.form.removeAttribute('data-paused');
}

/** Fertig (oder Tippen): letzte Ereignisse abwarten, Zusammenfassung wird die Nachricht. */
async function finishLive(focus = false) {
	const state = live;
	if (!state || state.ended) return;
	release(state);
	const done = $('[data-contact-done]', state.view.form) as HTMLButtonElement | null;
	if (done) done.disabled = true;
	await state.session.stop();
	if (done) done.disabled = false;
	if (live !== state) return;
	live = null;
	flushTyping();
	flushErrands();

	// Die Nachricht steht schon im Feld (wächst beim Sprechen mit); letzte Fassung nachziehen.
	applyDraft();
	const form = state.view.form;
	const points = summary;
	const field = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	markFilled(form);
	if (!points.length && !field?.value.trim()) {
		setState('idle');
		setStatus('Noch nichts zu hören. Bitte erneut sprechen oder die Nachricht schreiben.', true);
		// „Tippen“ gedrückt: trotzdem ins Feld.
		if (focus) field?.focus();
		return;
	}
	setState('review');
	requestAnimationFrame(() => markFilled(form));
	setStatus(points.length ? 'Die Nachricht ist fertig. Bitte prüfen, Mail-Adresse ergänzen und senden.' : '');
	announce('Fertig. Die Nachricht steht im Feld.');
	// „Tippen“: ins Feld. Sonst Fokus vom verschwundenen „Fertig“ auf „Weiter erzählen“.
	if (focus) field?.focus();
	else if (form.contains(document.activeElement) || document.activeElement === document.body)
		$<HTMLButtonElement>('.again', form)?.focus({ preventScroll: true });
}

/** Verbindung zum Server weg: abbrechen, Bescheid geben, Schreiben geht weiter. */
function failLive() {
	cancelLive();
	setState('idle');
	setStatus('Die Verbindung ist abgebrochen. Bitte erneut sprechen oder die Nachricht schreiben.', true);
}

/** Abbrechen ohne Ergebnis (Panel zu, Seitenwechsel): alles frei, zurück zum Start. */
function cancelLive() {
	const state = live;
	if (!state) return;
	live = null;
	release(state);
	state.session.cancel();
	flushTyping();
	flushErrands();
	state.view.form.dataset.state = 'idle';
	syncSend(state.view.form);
}

/** Zusammenfassung, Mitschrift und Antworten leeren (neue Anfrage). */
function clearConversation() {
	for (const sel of ['[data-contact-points]', '[data-contact-said]', '[data-contact-saying]', '[data-contact-answers]']) {
		const el = $(sel);
		if (el) el.textContent = '';
	}
	answered.clear();
	inserted = '';
	insertedCount = 0;
	message = '';
	summary = [];
}

// ---------- Senden ----------

async function send(form: HTMLFormElement) {
	const message = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	const email = form.querySelector<HTMLInputElement>('input[name="email"]');
	if (!message || !email) return;
	if (!message.value.trim()) {
		setStatus('Bitte zuerst schreiben oder erzählen, worum es geht.', true);
		markField(message, $('[data-contact-status]', form), true);
		message.focus();
		return;
	}
	if (!email.value.trim() || !email.checkValidity()) {
		setStatus('Bitte eine gültige Mail-Adresse eingeben, damit wir antworten können.', true);
		markField(email, $('[data-contact-status]', form), true);
		email.focus();
		return;
	}
	const topicInput = form.querySelector<HTMLInputElement>('input[name="topic"]:checked');
	const topic = topicInput?.value;
	const topicId = topicInput?.dataset.topic ?? 'none';
	const data = { email: email.value.trim(), message: message.value.trim(), ...(topic ? { topic } : {}) };

	// Ohne erreichbare API: Mailprogramm mit der fertigen Nachricht.
	const viaMailApp = () => {
		const body = `${data.message}\n\n${data.email}`;
		const subject = topic ? `Anfrage: ${topic}` : 'Anfrage';
		location.href = `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
		setStatus('Das Mailprogramm öffnet sich mit der Nachricht. Dort nur noch absenden.');
		track('contact_error', { reason: 'mail_app' });
	};
	setStatus('Wird gesendet …');
	try {
		let res: Response;
		try {
			res = await fetch(sendUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(data),
			});
		} catch {
			return viaMailApp();
		}
		if ([404, 405, 502, 503].includes(res.status)) return viaMailApp();
		if (res.status === 429) {
			setStatus('Gerade zu viele Nachrichten. Bitte in einer Stunde noch einmal oder direkt per Mail.', true);
			track('contact_error', { reason: 'rate_limit' });
			return;
		}
		if (!res.ok) throw new Error(`send ${res.status}`);
		track('contact_sent', { topic: topicId });
		// Gesendet: alles zurück auf Anfang, damit Weiter-Erzählen nicht die alte Anfrage fortsetzt.
		form.reset();
		clearConversation();
		markFilled(form);
		setState('idle');
		setStatus('Vielen Dank, die Nachricht ist angekommen. Wir melden uns per Mail.');
	} catch {
		setStatus(`Die Nachricht konnte nicht gesendet werden. Bitte direkt an ${contactEmail} schreiben.`, true);
		track('contact_error', { reason: 'failed' });
	}
}

// ---------- Kapitel finden, Maskottchen anlegen ----------

function attach() {
	const chapter = document.querySelector<HTMLElement>(`${PANEL} [data-contact]`);
	if (view?.chapter === chapter) return;
	detach();
	const form = chapter?.querySelector<HTMLFormElement>('[data-contact-form]');
	const el = chapter?.querySelector<HTMLElement>('[data-mascot]');
	if (!chapter || !form) return;
	// Neues Kapitel (nach Seitenwechsel frisch aus dem Template): Antworten wieder zeigen.
	answered.clear();
	inserted = '';
	insertedCount = 0;
	message = '';
	summary = [];
	const resize = new ResizeObserver(() => place());
	resize.observe(chapter);
	view = { chapter, form, mascot: el ? createMascot(el) : null, resize };
	// Steht schon Text drin (Browser hat ihn behalten): Senden gleich frei.
	markFilled(form);
	requestAnimationFrame(() => place(true));
}

function detach() {
	cancelLive();
	flushTyping();
	view?.mascot?.stop();
	view?.resize.disconnect();
	view = null;
}

onPage((signal) => {
	const panel = document.querySelector<HTMLElement>(PANEL);
	if (panel?.hasAttribute('data-open')) requestAnimationFrame(attach);
	// Panel auf: Inhalt steht gleich drin. Panel zu: Sprechen abbrechen, Maskottchen anhalten.
	const observer = new MutationObserver(() => {
		if (panel?.hasAttribute('data-open')) requestAnimationFrame(attach);
		else detach();
	});
	if (panel) observer.observe(panel, { attributes: true, attributeFilter: ['data-open'] });

	document.addEventListener(
		'click',
		(event) => {
			const target = event.target as Element | null;
			// Link irgendwo auf der Seite (z. B. „Partner werden“): Thema im Formular vorwählen.
			const pick = target?.closest?.<HTMLElement>('[data-contact-topic]');
			if (pick && view) {
				const radio = view.form.querySelector<HTMLInputElement>(`input[name="topic"][data-topic="${pick.dataset.contactTopic}"]`);
				if (radio) radio.checked = true;
			}
			if (!view || !target?.closest?.('[data-contact-form]')) return;
			if (target.closest('[data-contact-talk]')) startLive();
			else if (target.closest('[data-contact-done]')) finishLive();
			else if (target.closest('[data-contact-type]')) finishLive(true);
			else if (target.closest('[data-contact-pause]')) togglePause();
		},
		{ signal },
	);

	// Maskottchen schaut, wenn man sich einem der beiden Wege nähert.
	document.addEventListener(
		'pointerover',
		(event) => {
			const el = (event.target as Element | null)?.closest?.('[data-contact] :is(.talk, .compose)');
			const over = el ? (el.matches('.talk') ? 'talk' : 'write') : null;
			if (over !== hover) {
				hover = over;
				place();
			}
		},
		{ signal },
	);
	for (const type of ['focusin', 'focusout'] as const) {
		document.addEventListener(type, (e) => (e.target as Element | null)?.closest?.('[data-contact]') && setTimeout(place), {
			signal,
		});
	}

	document.addEventListener(
		'input',
		(event) => {
			const form = (event.target as Element | null)?.closest?.<HTMLFormElement>('[data-contact-form]');
			if (!form) return;
			markFilled(form);
			// Tippen in der Nachricht: Maskottchen nickt, schaut zur Schreibmarke und reagiert
			// auf bestimmte Zeichenfolgen („!!!“, „?“, „:)“, „Danke“ …).
			const field = event.target as HTMLTextAreaElement;
			if (field.matches('[data-contact-message]') && view?.form === form) {
				const kind = reactor?.next(field.value, field.selectionStart ?? field.value.length, (event as InputEvent).inputType ?? '');
				if (kind) view.mascot?.react(kind);
				else view.mascot?.tap();
				typedAt = performance.now();
				clearTimeout(pauseTimer);
				pauseTimer = window.setTimeout(() => place(), PAUSE + 50);
				place();
			}
		},
		{ signal },
	);
	// Feld bekommt Fokus: Reaktionen laden, Stand übernehmen (auch nach Zusammenfassung oder
	// Senden), ohne darauf zu reagieren.
	document.addEventListener(
		'focusin',
		(event) => {
			const field = event.target as Element | null;
			if (field?.matches?.('[data-contact-message]')) loadReactor(field as HTMLTextAreaElement);
		},
		{ signal },
	);
	// Schreibmarke bewegt (Pfeiltasten, Klick): Blick folgt.
	document.addEventListener(
		'selectionchange',
		() => {
			if (view && document.activeElement?.matches('[data-contact-message]')) place();
		},
		{ signal },
	);

	// In der Capture-Phase: vor dem Router, der Formulare sonst selbst abschickt.
	document.addEventListener(
		'submit',
		(event) => {
			const form = (event.target as Element | null)?.closest?.<HTMLFormElement>('[data-contact-form]');
			if (!form) return;
			event.preventDefault();
			event.stopPropagation();
			if (form.dataset.state !== 'live') send(form);
		},
		{ signal, capture: true },
	);

	signal.addEventListener('abort', () => {
		observer.disconnect();
		detach();
	});
});
