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
import { onPage } from './page';
import { answerFor } from './contact-answers';
import { mascot as createMascot, type Mascot, type Mood, type Spot } from './contact-mascot';
import { Reactor } from './contact-reactions';
import { sessionFactory, voiceAvailable, type LiveSession } from './contact-session';
import { contactEmail, maxRecordSeconds, sendUrl, type LiveEvent } from '../data/contact';

const root = document.documentElement;
const PANEL = '[data-page-panel="/ueber-uns"]';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
root.toggleAttribute('data-voice', voiceAvailable);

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
	timeout: number;
	level: number;
	ended: boolean;
	/** Angehalten: Mikro stumm, Zeit steht, Sitzung pausiert. */
	paused: boolean;
	/** Gesprochene Zeit in Sekunden (ohne Pausen). */
	spent: number;
}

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
 * Was zuletzt aus der Zusammenfassung in die Nachricht kam. Beim Weiter-Erzählen wird genau
 * dieser Block durch die längere Zusammenfassung ersetzt; hat jemand ihn inzwischen geändert,
 * kommen nur die neuen Punkte unten dazu.
 */
let inserted = '';
let insertedCount = 0;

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

/** Box offen halten, solange Text drin ist, und mit dem Text mitwachsen lassen. */
function markFilled(form: HTMLFormElement) {
	const field = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	const filled = !!field?.value.trim();
	form.toggleAttribute('data-filled', filled);
	if (!field) return;
	field.style.height = '';
	if (filled) field.style.height = `${field.scrollHeight + 2}px`;
}

// ---------- Maskottchen: wohin, wie gelaunt ----------

/** Worüber die Maus gerade ist: Erzählen oder Schreiben. */
let hover: 'talk' | 'write' | null = null;

/** Was getippt wird → Reaktion des Maskottchens (deterministisch, siehe contact-reactions.ts). */
const reactor = new Reactor();
/** Letzter Anschlag: nach einer Pause schaut es vom Text hoch zu dir. */
let typedAt = 0;
let pauseTimer = 0;
const PAUSE = 2500;

/** Spiegel-Element zum Messen der Schreibmarke, einmal angelegt, unsichtbar. */
let mirror: HTMLDivElement | null = null;
const MIRRORED = [
	'boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
	'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
	'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight',
	'textTransform', 'wordSpacing', 'textIndent', 'tabSize',
] as const;

/**
 * Schreibmarke in Pixeln (Bildschirm): Text bis zur Marke in ein unsichtbares Element mit
 * gleicher Schrift und Breite, Marke als leeres span, dessen Lage gemessen wird.
 */
function caretPoint(field: HTMLTextAreaElement) {
	if (!mirror) {
		mirror = document.createElement('div');
		mirror.setAttribute('aria-hidden', 'true');
		Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', overflow: 'hidden' });
		document.body.append(mirror);
	}
	const cs = getComputedStyle(field);
	for (const k of MIRRORED) mirror.style[k] = cs[k];
	const at = field.selectionEnd ?? field.value.length;
	mirror.textContent = field.value.slice(0, at);
	const mark = document.createElement('span');
	mark.textContent = '\u200b';
	mirror.append(mark);
	const r = field.getBoundingClientRect();
	const lineH = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45;
	return {
		x: r.left + mark.offsetLeft - field.scrollLeft,
		y: r.top + mark.offsetTop - field.scrollTop + lineH / 2,
	};
}

/**
 * Blick und Haltung beim Mitlesen: Richtung vom Maskottchen (Mitte von `from`) zur
 * Schreibmarke. look -1…1 je Achse, shift = wie weit es sich hinbewegt (Pixel), turn = Neigung.
 */
function readLook(field: HTMLTextAreaElement | null, from?: Element | null) {
	if (!field || !from) return { look: { x: 0, y: 1 }, shift: { x: 0, y: 0 }, turn: 0 };
	const c = caretPoint(field);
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

/** Ende des Textes in einem Element (letzte Zeile), für die Schreibmarke. */
function caretRect(el: HTMLElement) {
	const range = document.createRange();
	range.selectNodeContents(el);
	const rects = range.getClientRects();
	return rects.length ? rects[rects.length - 1] : el.getBoundingClientRect();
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
		else Object.assign(mood, { face: 0, read: 0 });
	} else if (state === 'live') {
		const job = queue[0];
		if (job?.el.isConnected) {
			// Schreibt: sitzt am Ende der Zeile, die gerade entsteht.
			const r = caretRect(job.el);
			const size = 28;
			const base = view.chapter.getBoundingClientRect();
			spot = spotOf(r, size, r.width + 4, r.height / 2 - size / 2);
			if (spot) spot.x = Math.min(spot.x, base.width - size);
			Object.assign(mood, { face: 1, read: 0, writing: true });
		} else {
			// Hört zu: oben rechts auf der Zusammenfassung, Blick auf die Mitschrift.
			const card = $('.summary');
			if (card) {
				const r = card.getBoundingClientRect();
				spot = spotOf(r, 36, r.width - 36 - 20, 14);
			}
			// Pause: schaut hoch zu dir und wartet.
			Object.assign(mood, { face: 1, read: 0, look: live?.paused ? { x: 0, y: 0.1 } : { x: -0.3, y: 1 } });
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

// ---------- Ereignisse der Sitzung ----------

function onEvent(event: LiveEvent) {
	if (!view) return;
	if (event.type === 'partial') {
		const saying = $('[data-contact-saying]');
		if (saying) saying.textContent = event.text;
	} else if (event.type === 'final') {
		const said = $('[data-contact-said]');
		if (said) said.textContent = `${said.textContent ? `${said.textContent} ` : ''}${event.text}`;
		const answer = answerFor(event.text, answered);
		if (answer) onEvent(answer);
		// Wie ein Chat: die Mitschrift bleibt über der Leiste im Blick.
		$('.transcript')?.scrollIntoView({ block: 'nearest', behavior: reduce() ? 'auto' : 'smooth' });
	} else if (event.type === 'summary') {
		const list = $('[data-contact-points]');
		if (!list) return;
		event.points.forEach((point, k) => {
			let li = list.children[k] as HTMLElement | undefined;
			if (!li) {
				li = document.createElement('li');
				list.append(li);
				enqueue(li, point);
			} else if (!queue.some((j) => j.el === li) && li.textContent !== point) {
				li.textContent = point;
			}
		});
	} else if (event.type === 'answer') {
		if (answered.has(event.question)) return;
		answered.add(event.question);
		const box = $('[data-contact-answers]');
		if (!box) return;
		const card = document.createElement('div');
		card.className = 'answer';
		const q = document.createElement('p');
		q.className = 'answer-q';
		q.textContent = `Du hast gefragt: ${event.question}`;
		const a = document.createElement('p');
		a.className = 'answer-a';
		const src = document.createElement('p');
		src.className = 'answer-src';
		src.append('Aus den ');
		const link = document.createElement('a');
		link.href = event.href ?? '/faq';
		link.textContent = 'FAQ';
		src.append(link);
		card.append(q, a, src);
		box.append(card);
		enqueue(a, event.answer);
		announce(`Antwort aus den FAQ zu: ${event.question}`);
	}
}

// ---------- Sprechen ----------

function setState(state: State) {
	if (!view) return;
	view.form.dataset.state = state;
	// Erst nach dem Umbau messen, dann noch einmal nach dem Hereinblenden.
	requestAnimationFrame(() => place());
	setTimeout(() => place(), 520);
}

async function startLive() {
	if (!view || live) return;
	const v = view;
	const factory = await sessionFactory();
	if (!factory) return;
	let stream: MediaStream;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	} catch {
		setStatus('Kein Zugriff aufs Mikrofon. Schreib uns einfach.', true);
		return;
	}
	// Panel inzwischen zu oder Seite gewechselt: gleich wieder freigeben.
	if (view !== v || !v.form.isConnected || !v.form.closest(`${PANEL}[data-open]`)) {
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
	}
	const saying = $('[data-contact-saying]');
	if (saying) saying.textContent = '';
	const context = {
		points: [...(list?.children ?? [])].map((li) => li.textContent?.trim() ?? '').filter(Boolean),
		said: $('[data-contact-said]')?.textContent ?? '',
	};
	setStatus('');

	const audio = new AudioContext();
	const analyser = audio.createAnalyser();
	analyser.fftSize = 1024;
	audio.createMediaStreamSource(stream).connect(analyser);

	const state: Live = {
		view: v,
		stream,
		audio,
		session: null as unknown as LiveSession,
		frame: 0,
		timeout: 0,
		level: 0,
		ended: false,
		paused: false,
		spent: 0,
	};
	live = state;
	state.session = factory({ stream, level: () => (state.paused ? 0 : state.level), emit: (e) => live === state && onEvent(e), context });
	setPaused(state, false);
	setState('live');
	announce(continuing ? 'Hört wieder zu. Die Zusammenfassung geht weiter.' : 'Hört zu. Die Zusammenfassung entsteht beim Sprechen.');
	runLevel(state, analyser);
}

/** Pegel: Balken in der Leiste, Augen des Maskottchens, Zeit. */
function runLevel(state: Live, analyser: AnalyserNode) {
	const bars = [...state.view.form.querySelectorAll<HTMLElement>('[data-contact-level] span')];
	const time = $('[data-contact-time]', state.view.form);
	const data = new Uint8Array(analyser.fftSize);
	const values = bars.map(() => 0);
	let prev = performance.now();
	let lastBar = 0;
	let lastMood = 0;
	const tick = (now: number) => {
		if (live !== state) return;
		const dt = (now - prev) / 1000;
		prev = now;
		analyser.getByteTimeDomainData(data);
		let sum = 0;
		for (const v of data) sum += ((v - 128) / 128) ** 2;
		// Pause: Mikro ist stumm, Pegel fällt auf null, Zeit bleibt stehen.
		const target = state.paused ? 0 : Math.min(1, Math.sqrt(sum / data.length) * 5);
		state.level += (target - state.level) * (target > state.level ? 0.5 : 0.12);
		if (!state.paused) state.spent += dt;
		if (time) time.textContent = formatTime(state.spent);
		// Längste Aufnahme erreicht (ohne Pausen gezählt): von selbst fertig.
		if (state.spent >= maxRecordSeconds) {
			finishLive();
			return;
		}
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
	state.paused = paused;
	state.stream.getAudioTracks().forEach((t) => (t.enabled = !paused));
	if (paused) state.session.pause();
	else state.session.resume();
	const form = state.view.form;
	form.toggleAttribute('data-paused', paused);
	const btn = $('[data-contact-pause]', form);
	if (btn) {
		btn.setAttribute('aria-pressed', String(paused));
		const label = btn.querySelector('.bar-label');
		if (label) label.textContent = paused ? 'Weiter' : 'Pause';
		btn.setAttribute('aria-label', paused ? 'Weiter sprechen' : 'Pause');
	}
	place();
}

function togglePause() {
	const state = live;
	if (!state || state.ended) return;
	setPaused(state, !state.paused);
	announce(state.paused ? 'Pausiert. Mikro ist stumm.' : 'Hört wieder zu.');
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

	const form = state.view.form;
	const points = [...form.querySelectorAll('[data-contact-points] li')].map((li) => li.textContent?.trim()).filter(Boolean);
	const field = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	if (field && points.length) {
		const line = (p: string) => `– ${p}`;
		const text = points.map(line).join('\n');
		if (inserted && field.value.includes(inserted)) {
			// Weiter erzählt, Block unverändert: durch die ganze Zusammenfassung ersetzen.
			field.value = field.value.replace(inserted, text);
		} else {
			// Neu, oder Block inzwischen bearbeitet: nur was noch nicht drin ist, unten dazu.
			const fresh = inserted ? points.slice(insertedCount).map(line).join('\n') : text;
			const before = field.value.trimEnd();
			if (fresh) field.value = before ? `${before}\n${fresh}` : fresh;
		}
		inserted = text;
		insertedCount = points.length;
	}
	markFilled(form);
	if (!points.length && !field?.value.trim()) {
		setState('idle');
		setStatus('Noch nichts gehört. Noch mal sprechen oder einfach schreiben.', true);
		return;
	}
	setState('review');
	requestAnimationFrame(() => markFilled(form));
	setStatus(points.length ? 'Das ist deine Nachricht. Lies drüber, Mail dazu, dann senden.' : '');
	announce('Fertig. Die Zusammenfassung steht jetzt als Nachricht in der Box.');
	if (focus) field?.focus();
}

/** Abbrechen ohne Ergebnis (Panel zu, Seitenwechsel): alles frei, zurück zum Start. */
function cancelLive() {
	const state = live;
	if (!state) return;
	live = null;
	release(state);
	state.session.cancel();
	flushTyping();
	state.view.form.dataset.state = 'idle';
}

// ---------- Senden ----------

async function send(form: HTMLFormElement) {
	const message = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	const email = form.querySelector<HTMLInputElement>('input[name="email"]');
	if (!message || !email) return;
	if (!message.value.trim()) {
		setStatus('Bitte schreib oder erzähl zuerst, worum es geht.', true);
		message.focus();
		return;
	}
	if (!email.value.trim() || !email.checkValidity()) {
		setStatus('Bitte eine gültige Mail-Adresse eingeben, damit wir antworten können.', true);
		email.focus();
		return;
	}
	const data = { email: email.value.trim(), message: message.value.trim() };

	if (!sendUrl) {
		const body = `${data.message}\n\n${data.email}`;
		location.href = `mailto:${contactEmail}?subject=${encodeURIComponent('Anfrage')}&body=${encodeURIComponent(body)}`;
		setStatus('Dein Mailprogramm öffnet sich mit der Nachricht. Dort nur noch absenden.');
		return;
	}
	setStatus('Wird gesendet …');
	try {
		const res = await fetch(sendUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data),
		});
		if (!res.ok) throw new Error(`send ${res.status}`);
		form.reset();
		inserted = '';
		insertedCount = 0;
		markFilled(form);
		setStatus('Danke, ist angekommen. Wir melden uns per Mail.');
	} catch {
		setStatus(`Senden hat nicht geklappt. Schreib uns gern direkt an ${contactEmail}.`, true);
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
	const resize = new ResizeObserver(() => place());
	resize.observe(chapter);
	view = { chapter, form, mascot: el ? createMascot(el) : null, resize };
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
				const kind = reactor.next(field.value, field.selectionStart ?? field.value.length, (event as InputEvent).inputType ?? '');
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
	// Schreibmarke bewegt (Pfeiltasten, Klick): Blick folgt.
	// Feld bekommt Fokus: Stand übernehmen (auch nach Zusammenfassung oder Senden), ohne Reaktion.
	document.addEventListener(
		'focusin',
		(event) => {
			const field = event.target as Element | null;
			if (field?.matches?.('[data-contact-message]')) reactor.reset((field as HTMLTextAreaElement).value);
		},
		{ signal },
	);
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
