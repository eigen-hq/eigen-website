/**
 * Häufige Fragen (Seite FAQ): nach Themen, je Thema ein Kapitel im Menü (navigation.ts liest
 * `topics`). Dazu strukturierte Daten für Suchmaschinen (Faq.astro).
 * Fragen zu Preisen folgen tiers.ts und den AGB (Rechtliches.astro); ändert sich dort etwas,
 * hier nachziehen. Neue Themen (z. B. Konto, Daten) einfach in `topics` ergänzen.
 */
import { tiers } from './tiers';

const pro = tiers.find((t) => t.id === 'pro')!;
const business = tiers.find((t) => t.id === 'business')!;

/** Themen in Menü-Reihenfolge, mit Satz unter der Überschrift. */
export const topics = [
	{ title: 'Pläne', hint: 'Was in welchem Plan steckt' },
	{ title: 'Abrechnung', hint: 'Bezahlen, wechseln, kündigen' },
] as const;

export interface Faq {
	topic: (typeof topics)[number]['title'];
	q: string;
	a: string;
}

export const faq: Faq[] = [
	{
		topic: 'Abrechnung',
		q: 'Was zählt als Person?',
		a: 'Jedes Konto mit Zugang zum Workspace. Abgerechnet wird nach der Zahl dieser Konten.',
	},
	{
		topic: 'Pläne',
		q: `Warum zahlt ein Team bei Pro mindestens für ${pro.price.people} Personen?`,
		a: `Pro und Business bringen eigenen Speicher und eigene Leistung für Apps und Services mit. Deshalb wird Pro für mindestens ${pro.price.people} und Business für mindestens ${business.price.people} Personen berechnet. Bei Pro sind es dafür höchstens ${pro.price.cap} € im Monat, auch wenn weitere Personen dazukommen.`,
	},
	{
		topic: 'Pläne',
		q: 'Was passiert, wenn Kostenlos nicht mehr reicht?',
		a: 'Ab der sechsten Person oder mit mehr als 4 Apps und Services ist ein Wechsel zu Pro nötig. Der Wechsel in einen größeren Plan gilt sofort.',
	},
	{
		topic: 'Pläne',
		q: 'Was bedeutet „Leistung für 6–10 Apps und Services“?',
		a: 'Die Rechenleistung des Plans reicht für so viele Apps und Services gleichzeitig. Wo genau in der Spanne, hängt davon ab, wie viel die einzelnen Apps brauchen. Services sind Zusatzleistungen, die über mehrere Apps reichen.',
	},
	{
		topic: 'Pläne',
		q: 'Was ist im Preis enthalten?',
		a: 'Backups, Updates und der Ops-Agent sind in jedem Plan enthalten, ebenso Login mit Rollen und Rechten. Alle Preise enthalten die Mehrwertsteuer.',
	},
	{
		topic: 'Abrechnung',
		q: 'Wie wird bezahlt?',
		a: 'Monatlich im Voraus per Kreditkarte, SEPA-Lastschrift, Apple Pay oder Google Pay. Kommen im laufenden Monat Personen dazu, wird nur der Rest des Monats anteilig berechnet. Die Rechnung kommt per E-Mail.',
	},
	{
		topic: 'Abrechnung',
		q: 'Lässt sich der Plan wechseln oder kündigen?',
		a: 'Ja, jederzeit. Alle bezahlten Pläne sind monatlich kündbar. Ein größerer Plan gilt sofort, ein kleinerer ab dem nächsten Monat. Nach dem Ende bleiben die Daten 30 Tage zum Export abrufbar.',
	},
];
