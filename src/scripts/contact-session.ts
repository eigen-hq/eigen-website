/**
 * Sprechen (Kontakt): eine Sitzung nimmt das Mikro und liefert LiveEvents (data/contact.ts).
 * Mit eigenem Server über `liveUrl`, sonst in der Entwicklung die Demo (contact-demo.ts, wird
 * nur unter import.meta.env.DEV geladen und landet so nicht im Build).
 */
import { liveUrl, type LiveEvent } from '../data/contact';

export interface LiveSession {
	/** Aufhören: schickt das Ende, wartet auf die letzten Ereignisse (höchstens ein paar Sekunden). */
	stop(): Promise<void>;
	/** Sofort abbrechen, ohne auf etwas zu warten (Panel zu, Seitenwechsel). */
	cancel(): void;
	/** Aufnahme anhalten und weiterlaufen lassen. */
	pause(): void;
	resume(): void;
}

/** Stand bisher, wenn weiter erzählt wird (sonst leer). */
export interface SessionContext {
	points: string[];
	said: string;
}

export interface SessionInput {
	stream: MediaStream;
	/** Pegel der Stimme gerade, 0…1. */
	level: () => number;
	emit: (event: LiveEvent) => void;
	/** Verbindung weg, bevor das Ende kam (nicht nach stop/cancel). */
	fail: () => void;
	context: SessionContext;
}

export type StartSession = (input: SessionInput) => LiveSession;

/** Eigener Server: Aufnahme in Stücken über den WebSocket, Ereignisse als JSON zurück. */
const serverSession: StartSession = ({ stream, emit, fail, context }) => {
	const ws = new WebSocket(liveUrl!);
	ws.binaryType = 'arraybuffer';
	const recorder = new MediaRecorder(stream);
	let finished: () => void = () => {};
	const done = new Promise<void>((resolve) => (finished = resolve));
	recorder.addEventListener('dataavailable', (e) => {
		if (e.data.size && ws.readyState === WebSocket.OPEN) ws.send(e.data);
	});
	let paused = false;
	// Ende von uns (stop/cancel) oder vom Server (done): kein Fehler. Sonst Verbindung verloren.
	let closing = false;
	ws.addEventListener('open', () => {
		ws.send(JSON.stringify({ type: 'context', ...context }));
		recorder.start(250);
		if (paused) recorder.pause();
	});
	ws.addEventListener('message', (e) => {
		if (typeof e.data !== 'string') return;
		const event = JSON.parse(e.data) as LiveEvent | { type: 'done' };
		if (event.type !== 'done') return emit(event);
		closing = true;
		finished();
	});
	const lost = () => {
		finished();
		if (closing) return;
		closing = true;
		if (recorder.state !== 'inactive') recorder.stop();
		fail();
	};
	ws.addEventListener('close', lost);
	ws.addEventListener('error', lost);
	const cancel = () => {
		closing = true;
		if (recorder.state !== 'inactive') recorder.stop();
		ws.close();
		finished();
	};
	return {
		cancel,
		pause() {
			paused = true;
			if (recorder.state === 'recording') recorder.pause();
		},
		resume() {
			paused = false;
			if (recorder.state === 'paused') recorder.resume();
		},
		async stop() {
			closing = true;
			if (recorder.state === 'paused') recorder.resume();
			if (recorder.state !== 'inactive') recorder.stop();
			// Letztes Stück noch senden lassen, dann das Ende melden.
			await new Promise((r) => setTimeout(r, 50));
			if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'end' }));
			await Promise.race([done, new Promise((r) => setTimeout(r, 5000))]);
			ws.close();
		},
	};
};

/** Sitzung je nach Umgebung; null, wenn Sprechen hier nicht geht. */
export async function sessionFactory(): Promise<StartSession | null> {
	if (liveUrl) return serverSession;
	if (import.meta.env.DEV) return (await import('./contact-demo')).demoSession;
	return null;
}

/** Ob Sprechen angeboten wird (Server oder Entwicklung, Browser mit Mikro). */
export const voiceAvailable =
	(!!liveUrl || import.meta.env.DEV) && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
