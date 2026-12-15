/**
 * Demo fürs Sprechen (Kontakt), solange kein Server da ist, lokal wie live (die Seite zeigt
 * dazu „Demo“). Das Mikro dient nur dem Pegel, nichts verlässt den Browser. Ein festes
 * Beispiel, Wort für Wort: läuft nur weiter, solange das Mikro Stimme hört, und gibt NICHT
 * wieder, was wirklich gesagt wird.
 * Nach jedem Satz wächst die Zusammenfassung um ihren Punkt, so wie es der Server später tut.
 */
import type { StartSession } from './contact-session';

/**
 * Satz, sein Punkt für die Zusammenfassung und wie er in der ausformulierten Nachricht steht:
 * `text` als Satz im Fließtext, `ask` als Frage in der Aufzählung.
 */
const script: { said: string; point: string; text?: string; ask?: string }[] = [
	{
		said: 'Hallo, wir sind eine kleine Agentur aus Leipzig, acht Personen.',
		point: 'Agentur aus Leipzig, 8 Personen',
		text: 'wir sind eine kleine Agentur aus Leipzig mit acht Personen.',
	},
	{
		said: 'Im Moment laufen Mail und Kalender über Google Workspace, dazu nutzen wir Slack.',
		point: 'Heute: Google Workspace für Mail und Kalender, dazu Slack',
		text: 'Mail und Kalender laufen bei uns gerade über Google Workspace, für den Austausch im Team nutzen wir Slack.',
	},
	{
		said: 'Wir überlegen, das alles zu Eigen umzuziehen.',
		point: 'Wollen komplett zu Eigen wechseln',
		text: 'Wir überlegen, das alles zu Eigen umzuziehen.',
	},
	{
		said: 'Was zählt bei euch eigentlich als Person, also zahlen wir auch für unsere Freelancer?',
		point: 'Frage: Zählen Freelancer als Person?',
		ask: 'Zählen Freelancer bei euch als Person, zahlen wir also auch für sie?',
	},
	{
		said: 'Und wie wird bezahlt, geht das auch per Lastschrift?',
		point: 'Frage: Bezahlung per Lastschrift?',
		ask: 'Können wir per Lastschrift bezahlen?',
	},
	{
		said: 'Am liebsten würden wir im Januar umsteigen und hätten gern vorher ein kurzes Gespräch.',
		point: 'Wunsch: Umstieg im Januar, vorher kurzes Gespräch',
		text: 'Am liebsten würden wir im Januar umsteigen. Vorher hätten wir gern ein kurzes Gespräch mit euch.',
	},
	// Nachträge, meist erst beim Weiter-Erzählen erreicht.
	{
		said: 'Ach ja, in unseren Postfächern liegen ungefähr zehn Jahre Mails, die müssten mit.',
		point: 'Alte Mails (etwa 10 Jahre) sollen mit umziehen',
		text: 'In unseren Postfächern liegen rund zehn Jahre Mails, die sollen mit umziehen.',
	},
	{
		said: 'Unsere Domain würden wir gern behalten.',
		point: 'Eigene Domain soll bleiben',
		text: 'Unsere Domain würden wir gern behalten.',
	},
	{
		said: 'Gibt es eigentlich auch eine kleine Einführung für das Team?',
		point: 'Frage: Einführung für das Team?',
		ask: 'Gibt es eine kleine Einführung für das Team?',
	},
];

/** Steht da, wenn weiter gesprochen wird, das Beispiel aber schon ganz erzählt ist. */
const END = 'Das Demo-Beispiel ist hier zu Ende. Mit Fertig steht die Nachricht in der Box.';

/**
 * Nachricht aus den ersten `n` Sätzen, wie sie der Server ausformulieren würde: Anrede,
 * Fließtext in Absätzen, Fragen gesammelt als Aufzählung, Gruß.
 */
function messageFor(n: number) {
	const parts = script.slice(0, n);
	if (!parts.length) return '';
	const blocks: string[] = [];
	let para: string[] = [];
	let asks: string[] = [];
	const flushPara = () => {
		if (para.length) blocks.push(para.join(' '));
		para = [];
	};
	const flushAsks = () => {
		if (asks.length) blocks.push(`${asks.length === 1 ? 'Dazu eine Frage:' : 'Dazu ein paar Fragen:'}\n${asks.map((a) => `– ${a}`).join('\n')}`);
		asks = [];
	};
	for (const s of parts) {
		if (s.ask) {
			flushPara();
			asks.push(s.ask);
		} else if (s.text) {
			flushAsks();
			para.push(s.text);
		}
	}
	flushPara();
	flushAsks();
	// Der erste Satz beginnt klein: Er setzt die Anrede „Hallo,“ fort.
	return `Hallo,\n\n${blocks.join('\n\n')}\n\nViele Grüße`;
}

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
	let ended = false;
	const points: string[] = [...context.points];

	const finishSentence = () => {
		const s = script[sentence];
		emit({ type: 'final', text: s.said });
		emit({ type: 'partial', text: '' });
		points.push(s.point);
		emit({ type: 'summary', points: [...points] });
		sentence++;
		emit({ type: 'message', text: messageFor(sentence) });
		word = 0;
	};

	const timer = window.setInterval(() => {
		const now = performance.now();
		const dt = (now - last) / 1000;
		last = now;
		if (paused || level() < VOICE) return;
		// Beispiel schon ganz erzählt (z. B. nach Weiter erzählen): sagen statt stumm bleiben.
		if (sentence >= script.length) {
			if (!ended) emit({ type: 'note', text: END });
			ended = true;
			return;
		}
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
