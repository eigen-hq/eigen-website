/**
 * Kontakt (pages/Kontakt.astro): Nachricht einsprechen und als Text ins Feld holen, dann senden.
 * Zustände am Formular (data-state): idle → recording → transcribing → idle.
 * Am Dokument gelauscht, eingebunden von HeroLayout: Der Panel-Inhalt kommt bei nicht direkt
 * aufgerufenen Seiten erst beim Öffnen aus dem <template>, ein Skript darin liefe nie.
 * Mikro wird freigegeben bei Fertig, nach der Höchstdauer, beim Schließen des Panels und beim
 * Seitenwechsel. Endpunkte und warum es noch keine gibt: data/contact.ts.
 */
import { onPage } from './page';
import { contactEmail, maxRecordSeconds, sendUrl, transcribeUrl } from '../data/contact';

const root = document.documentElement;
const PANEL = '[data-page-panel="/ueber-uns"]';

/** Ohne eigenen Server nur in der Entwicklung, mit Beispieltext (data/contact.ts). */
const voiceAvailable =
	(!!transcribeUrl || import.meta.env.DEV) &&
	!!navigator.mediaDevices?.getUserMedia &&
	typeof MediaRecorder !== 'undefined';
root.toggleAttribute('data-voice', voiceAvailable);

type State = 'idle' | 'recording' | 'transcribing';

/** Laufende Aufnahme: alles, was beim Aufhören wieder frei werden muss. */
interface Recording {
	form: HTMLFormElement;
	stream: MediaStream;
	recorder: MediaRecorder;
	chunks: Blob[];
	audio: AudioContext;
	frame: number;
	timeout: number;
	discard: boolean;
}

let current: Recording | null = null;

const setState = (form: HTMLFormElement, state: State) => (form.dataset.state = state);

function setStatus(form: HTMLFormElement, text: string, error = false) {
	const status = form.querySelector<HTMLElement>('[data-contact-status]');
	if (!status) return;
	status.textContent = text;
	status.classList.toggle('is-error', error);
}

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Gesprochenes → Text. Eigener Server (Whisper, aufgeräumt) oder in der Entwicklung ein Beispiel. */
async function transcribe(blob: Blob): Promise<string> {
	if (transcribeUrl) {
		const body = new FormData();
		body.append('audio', blob, 'nachricht.webm');
		const res = await fetch(transcribeUrl, { method: 'POST', body });
		if (!res.ok) throw new Error(`transcribe ${res.status}`);
		const { text } = (await res.json()) as { text?: string };
		return (text ?? '').trim();
	}
	// Nur astro dev: Platzhalter, damit sich der Ablauf ohne Server ausprobieren lässt.
	await new Promise((r) => setTimeout(r, 1200));
	return 'Hallo, wir sind ein Team aus acht Leuten und nutzen gerade Google Workspace und Slack. Wir überlegen, auf Eigen umzusteigen, und hätten gern ein kurzes Gespräch dazu, wie der Umzug von Mail und Kalender abläuft. (Beispieltext aus der Entwicklung, keine echte Umwandlung.)';
}

/** Pegel der Stimme als --v (0…1) am Kreis, geglättet, dazu die Zeit. */
function runLevel(rec: Recording, analyser: AnalyserNode) {
	const orb = rec.form.querySelector<HTMLElement>('[data-contact-mic]');
	const time = rec.form.querySelector<HTMLElement>('[data-contact-time]');
	const data = new Uint8Array(analyser.fftSize);
	const start = performance.now();
	let level = 0;
	const tick = (now: number) => {
		if (current !== rec) return;
		if (time) time.textContent = formatTime((now - start) / 1000);
		analyser.getByteTimeDomainData(data);
		let sum = 0;
		for (const v of data) sum += ((v - 128) / 128) ** 2;
		const target = Math.min(1, Math.sqrt(sum / data.length) * 5);
		// Schnell hoch, langsam runter: wirkt wie Sprechen, nicht wie Flackern.
		level += (target - level) * (target > level ? 0.5 : 0.12);
		orb?.style.setProperty('--v', level.toFixed(3));
		rec.frame = requestAnimationFrame(tick);
	};
	rec.frame = requestAnimationFrame(tick);
}

/** Text in der Box: bleibt aufgeklappt, auch ohne Fokus. */
const markFilled = (form: HTMLFormElement) =>
	form.toggleAttribute('data-filled', !!form.querySelector<HTMLTextAreaElement>('[data-contact-message]')?.value.trim());

async function startRecording(form: HTMLFormElement) {
	let stream: MediaStream;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	} catch {
		setStatus(form, 'Kein Zugriff aufs Mikrofon. Schreib uns einfach.', true);
		return;
	}
	// Panel inzwischen zu oder Seite gewechselt: gleich wieder freigeben.
	if (!form.isConnected || !form.closest(`${PANEL}[data-open]`)) {
		stream.getTracks().forEach((t) => t.stop());
		return;
	}
	const recorder = new MediaRecorder(stream);
	const audio = new AudioContext();
	const analyser = audio.createAnalyser();
	analyser.fftSize = 1024;
	audio.createMediaStreamSource(stream).connect(analyser);

	const rec: Recording = { form, stream, recorder, chunks: [], audio, frame: 0, timeout: 0, discard: false };
	current = rec;
	recorder.addEventListener('dataavailable', (e) => e.data.size && rec.chunks.push(e.data));
	recorder.addEventListener('stop', () => finish(rec));
	recorder.start();
	rec.timeout = window.setTimeout(() => stopRecording(), maxRecordSeconds * 1000);
	setStatus(form, '');
	setState(form, 'recording');
	form.querySelector<HTMLElement>('[data-contact-mic]')?.setAttribute('aria-label', 'Aufnahme beenden');
	runLevel(rec, analyser);
}

/** Aufhören. discard: Aufnahme verwerfen (Panel zu, Seitenwechsel). */
function stopRecording(discard = false) {
	const rec = current;
	if (!rec) return;
	current = null;
	rec.discard = discard;
	cancelAnimationFrame(rec.frame);
	clearTimeout(rec.timeout);
	rec.stream.getTracks().forEach((t) => t.stop());
	rec.audio.close().catch(() => {});
	const orb = rec.form.querySelector<HTMLElement>('[data-contact-mic]');
	orb?.style.removeProperty('--v');
	orb?.setAttribute('aria-label', 'Sprechen');
	if (rec.recorder.state !== 'inactive') rec.recorder.stop();
	else finish(rec);
}

/** Aufnahme fertig: umwandeln und an den Text im Feld anhängen. */
async function finish(rec: Recording) {
	const { form } = rec;
	if (rec.discard || !rec.chunks.length) {
		setState(form, 'idle');
		return;
	}
	setState(form, 'transcribing');
	const field = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	try {
		const text = await transcribe(new Blob(rec.chunks, { type: rec.recorder.mimeType }));
		if (field && text) {
			const before = field.value.trimEnd();
			field.value = before ? `${before}\n\n${text}` : text;
			markFilled(form);
			setStatus(form, 'Das hast du gesagt. Lies kurz drüber, Mail dazu, dann senden.');
		} else {
			setStatus(form, 'Nichts verstanden. Noch mal sprechen oder schreiben.', true);
		}
	} catch {
		setStatus(form, 'Umwandeln hat nicht geklappt. Noch mal sprechen oder schreiben.', true);
	}
	setState(form, 'idle');
	// Kein Fokus ins Feld: auf dem Handy ginge sonst die Tastatur auf und verdeckte den Text.
	field?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/** Prüfen und senden: eigener Server, sonst das Mailprogramm mit der fertigen Nachricht. */
async function send(form: HTMLFormElement) {
	const message = form.querySelector<HTMLTextAreaElement>('[data-contact-message]');
	const email = form.querySelector<HTMLInputElement>('input[name="email"]');
	if (!message || !email) return;
	if (!message.value.trim()) {
		setStatus(form, 'Bitte schreib oder sprich zuerst deine Nachricht.', true);
		message.focus();
		return;
	}
	if (!email.value.trim() || !email.checkValidity()) {
		setStatus(form, 'Bitte eine gültige Mail-Adresse eingeben, damit wir antworten können.', true);
		email.focus();
		return;
	}
	const data = { email: email.value.trim(), message: message.value.trim() };

	if (!sendUrl) {
		const body = `${data.message}\n\n${data.email}`;
		location.href = `mailto:${contactEmail}?subject=${encodeURIComponent('Anfrage')}&body=${encodeURIComponent(body)}`;
		setStatus(form, 'Dein Mailprogramm öffnet sich mit der Nachricht. Dort nur noch absenden.');
		return;
	}
	setStatus(form, 'Wird gesendet …');
	try {
		const res = await fetch(sendUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data),
		});
		if (!res.ok) throw new Error(`send ${res.status}`);
		form.reset();
		markFilled(form);
		setStatus(form, 'Danke, ist angekommen. Wir melden uns per Mail.');
	} catch {
		setStatus(form, `Senden hat nicht geklappt. Schreib uns gern direkt an ${contactEmail}.`, true);
	}
}

onPage((signal) => {
	document.addEventListener(
		'click',
		(event) => {
			const mic = (event.target as Element | null)?.closest?.('[data-contact-mic]');
			const form = mic?.closest<HTMLFormElement>('[data-contact-form]');
			if (!form) return;
			if (form.dataset.state === 'recording') stopRecording();
			else if (form.dataset.state === 'idle' && !current) startRecording(form);
		},
		{ signal },
	);

	document.addEventListener(
		'input',
		(event) => {
			const form = (event.target as Element | null)?.closest?.<HTMLFormElement>('[data-contact-form]');
			if (form) markFilled(form);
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
			if (form.dataset.state !== 'idle') return;
			send(form);
		},
		{ signal, capture: true },
	);

	// Panel zu: Aufnahme verwerfen, Mikro frei.
	const panel = document.querySelector<HTMLElement>(PANEL);
	const observer = new MutationObserver(() => {
		if (!panel?.hasAttribute('data-open')) stopRecording(true);
	});
	if (panel) observer.observe(panel, { attributes: true, attributeFilter: ['data-open'] });

	signal.addEventListener('abort', () => {
		observer.disconnect();
		stopRecording(true);
	});
});
