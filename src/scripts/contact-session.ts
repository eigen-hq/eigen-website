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
}

export interface SessionInput {
	stream: MediaStream;
	/** Pegel der Stimme gerade, 0…1. */
	level: () => number;
	emit: (event: LiveEvent) => void;
}

export type StartSession = (input: SessionInput) => LiveSession;

/** Eigener Server: Aufnahme in Stücken über den WebSocket, Ereignisse als JSON zurück. */
const serverSession: StartSession = ({ stream, emit }) => {
	const ws = new WebSocket(liveUrl!);
	ws.binaryType = 'arraybuffer';
	const recorder = new MediaRecorder(stream);
	let finished: () => void = () => {};
	const done = new Promise<void>((resolve) => (finished = resolve));
	recorder.addEventListener('dataavailable', (e) => {
		if (e.data.size && ws.readyState === WebSocket.OPEN) ws.send(e.data);
	});
	ws.addEventListener('open', () => recorder.start(250));
	ws.addEventListener('message', (e) => {
		if (typeof e.data !== 'string') return;
		const event = JSON.parse(e.data) as LiveEvent | { type: 'done' };
		if (event.type === 'done') finished();
		else emit(event);
	});
	ws.addEventListener('close', () => finished());
	ws.addEventListener('error', () => finished());
	const cancel = () => {
		if (recorder.state !== 'inactive') recorder.stop();
		ws.close();
		finished();
	};
	return {
		cancel,
		async stop() {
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
