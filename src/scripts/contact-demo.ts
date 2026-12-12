/**
 * Demo fürs Sprechen (Kontakt), solange kein Server da ist, lokal wie live (die Seite zeigt
 * dazu „Demo“). Das Mikro dient nur dem Pegel, nichts verlässt den Browser. Ein festes
 * Beispiel, Wort für Wort: läuft nur weiter, solange das Mikro Stimme hört, und gibt NICHT
 * wieder, was wirklich gesagt wird.
 * Nach jedem Satz wächst die Zusammenfassung um ihren Punkt, so wie es der Server später tut.
 */
import type { StartSession } from './contact-session';

/** Satz und der Punkt, den er zur Zusammenfassung beiträgt. */
const script: { said: string; point: string }[] = [
	{ said: 'Hallo, wir sind eine kleine Agentur aus Leipzig, acht Leute.', point: 'Agentur aus Leipzig, 8 Personen' },
	{
		said: 'Im Moment laufen Mail und Kalender über Google Workspace, dazu nutzen wir Slack.',
		point: 'Heute: Google Workspace für Mail und Kalender, dazu Slack',
	},
	{ said: 'Wir überlegen, das alles zu Eigen umzuziehen.', point: 'Wollen komplett zu Eigen wechseln' },
	{
		said: 'Was zählt bei euch eigentlich als Person, also zahlen wir auch für unsere Freelancer?',
		point: 'Frage: Zählen Freelancer als Person?',
	},
	{ said: 'Und wie wird bezahlt, geht das auch per Lastschrift?', point: 'Frage: Bezahlung per Lastschrift?' },
	{
		said: 'Am liebsten würden wir im Januar umsteigen und hätten gern vorher ein kurzes Gespräch.',
		point: 'Wunsch: Umstieg im Januar, vorher kurzes Gespräch',
	},
];

/** Ab diesem Pegel zählt es als Sprechen. */
const VOICE = 0.06;
/** Wörter pro Sekunde, etwa normales Sprechtempo. */
const WPS = 2.6;

export const demoSession: StartSession = ({ level, emit, context }) => {
	// Weiter erzählen: dort weitermachen, wo die Zusammenfassung aufgehört hat.
	let sentence = Math.min(context.points.length, script.length);
	let word = 0;
	let budget = 0;
	let last = performance.now();
	let paused = false;
	const points: string[] = [...context.points];

	const finishSentence = () => {
		const s = script[sentence];
		emit({ type: 'final', text: s.said });
		emit({ type: 'partial', text: '' });
		points.push(s.point);
		emit({ type: 'summary', points: [...points] });
		sentence++;
		word = 0;
	};

	const timer = window.setInterval(() => {
		const now = performance.now();
		const dt = (now - last) / 1000;
		last = now;
		if (paused || sentence >= script.length || level() < VOICE) return;
		budget += dt * WPS;
		const words = script[sentence].said.split(' ');
		let moved = false;
		while (budget >= 1 && word < words.length) {
			budget -= 1;
			word++;
			moved = true;
		}
		if (!moved) return;
		if (word >= words.length) finishSentence();
		else emit({ type: 'partial', text: words.slice(0, word).join(' ') });
	}, 80);

	const cancel = () => clearInterval(timer);
	return {
		cancel,
		pause() {
			paused = true;
		},
		resume() {
			paused = false;
			last = performance.now();
		},
		async stop() {
			cancel();
			// Angefangener Satz: wie der Server ihn am Ende noch fertig erkennt.
			if (sentence < script.length && word > 0) finishSentence();
			await new Promise((r) => setTimeout(r, 400));
		},
	};
};
