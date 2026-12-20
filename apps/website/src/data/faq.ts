/**
 * Häufige Fragen (Seite FAQ): nach Themen, je Thema ein Kapitel im Menü (navigation.ts liest
 * `topics`). Dazu strukturierte Daten für Suchmaschinen (Faq.astro).
 * Fragen zu Preisen folgen tiers.ts und den AGB (Rechtliches.astro); ändert sich dort etwas,
 * hier nachziehen. Neue Themen einfach in `topics` ergänzen.
 * Grundlagen und Daten: nur Fakten, die auch auf Produkt, Open Source und Rechtliches stehen.
 * Fragen so formuliert, wie Unternehmen und KI-Assistenten sie stellen (docs/seo-keywords.md).
 */
import { tiers } from './tiers';

const pro = tiers.find((t) => t.id === 'pro')!;
const business = tiers.find((t) => t.id === 'business')!;

/** Themen in Menü-Reihenfolge, mit Satz unter der Überschrift. */
export const topics = [
	{ title: 'Grundlagen', hint: 'Was Eigen übernimmt' },
	{ title: 'Daten', hint: 'Wo sie liegen, wem sie gehören' },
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
		topic: 'Grundlagen',
		q: 'Braucht ein Unternehmen mit Eigen noch eine IT-Abteilung oder einen IT-Dienstleister?',
		a: 'Für den laufenden Betrieb nicht. Eigen legt Konten an und sperrt sie wieder, vergibt Zugänge, betreibt den Mailserver, sichert jede Nacht und spielt Updates ein. Was sonst nebenher anfällt, erledigt der Ops-Agent. Geräte verwaltet Eigen noch nicht. Geplant ist: Das Unternehmen kauft seine Geräte selbst, und sobald die Eigen-App darauf installiert ist, verwaltet die Platform das Gerät mit.',
	},
	{
		topic: 'Grundlagen',
		q: 'Was unterscheidet Eigen von einer externen IT-Abteilung?',
		a: 'Eine externe IT-Abteilung ist ein Dienstleister: Wenn etwas zu tun ist, beauftragt das Unternehmen Menschen, die sich darum kümmern. Eigen ist Service as a Software, also die IT-Abteilung als Produkt. Konten, Zugänge, Mailserver, Backups und Updates erledigt die Software selbst, und was nebenher anfällt, übernimmt ein KI-Agent, der Ops-Agent. So haben auch kleine Unternehmen alles, was sonst eine IT-Abteilung macht, ohne eine einzustellen oder zu beauftragen. Klappt trotzdem einmal etwas nicht, ist der Support von Eigen erreichbar.',
	},
	{
		topic: 'Grundlagen',
		q: 'Wie bekommt ein Unternehmen eine E-Mail-Adresse mit eigener Domain?',
		a: 'Die Domain bringt das Unternehmen selbst mit. Ab Pro betreibt Eigen darüber den Mailserver, Postfächer wie info@firma.de inklusive, und auch die Apps laufen unter der Domain. Im Plan Kostenlos gibt es eine @eigen-mail Adresse.',
	},
	{
		topic: 'Grundlagen',
		q: 'Funktioniert Eigen mit Outlook, Apple Mail und dem Smartphone?',
		a: 'Ja. Eigen setzt auf offene Standards: Mail, Kalender und Kontakte lassen sich in Outlook, Apple Mail und Kalender oder der Mail-App auf dem Smartphone einrichten. Wer mag, arbeitet stattdessen in Eigen Workspace.',
	},
	{
		topic: 'Grundlagen',
		q: 'Was gehört zu Eigen Workspace?',
		a: 'Sender für Mail, Chat und Calls, dazu Kalender, Cloud als Cloud-Speicher für Dateien und Ordner und die Office-Apps Writer für Dokumente, Slider für Präsentationen und Reader für PDFs und Formulare. Alle nutzen dieselben Konten und denselben Login. Der Speicher fasst 100 GB im Plan Kostenlos, 1 TB mit Pro und 3 TB mit Business.',
	},
	{
		topic: 'Grundlagen',
		q: 'Welche Apps lassen sich mit Eigen nutzen?',
		a: 'Neben Eigen Workspace kommen weitere Open-Source-Apps mit einem Klick aus dem Katalog dazu, alle mit demselben Login, gesichert und aktualisiert. Eigene Apps kommen per Git-Push oder Docker-Image dazu, mit Domain und HTTPS.',
	},
	{
		topic: 'Grundlagen',
		q: 'Mit welcher KI arbeitet der Assistent?',
		a: 'Mit Claude, ChatGPT, Le Chat oder einem eigenen Modell, das entscheidet das Unternehmen. Der Assistent sieht nur, was die jeweilige Person sehen darf, und fragt nach, bevor er etwas löscht.',
	},
	{
		topic: 'Daten',
		q: 'Wo liegen die Daten?',
		a: 'In Rechenzentren in Deutschland, die täglichen Backups an einem zweiten Standort in Deutschland. Eine externe KI sieht Daten nur, wenn das Unternehmen sie einschaltet.',
	},
	{
		topic: 'Daten',
		q: 'Lässt sich Eigen auch selbst hosten?',
		a: 'Ja. Eigen Platform und Eigen Workspace sind Open Source unter der AGPL-3.0 und laufen auch auf eigenen Servern. Das Hosting von Eigen und eine selbst betriebene Installation nutzen denselben Code, ein Wechsel ist jederzeit möglich, Daten und Apps ziehen mit.',
	},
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
