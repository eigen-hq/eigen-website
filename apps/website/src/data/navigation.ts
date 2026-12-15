import { topics } from './faq';

export interface NavLink {
	label: string;
	href: string;
}

/** Bereich mit genau einer Unterebene. */
export interface NavSection {
	title: string;
	href: string;
	links: NavLink[];
}

/** Kapitel-Anker aus einem Linktext: „Microsoft 365“ → microsoft-365, „Über uns“ → ueber-uns. */
export function slug(text: string) {
	return text
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

/** Bereich mit Seite: jeder Link ist ein Kapitel darauf (`/seite#kapitel`). */
function section(title: string, href: string, labels: string[]): NavSection {
	return { title, href, links: labels.map((label) => ({ label, href: `${href}#${slug(label)}` })) };
}

/** Hauptmenü: Bereiche und ihre Links, beide klickbar.
 *  Jeder Bereich öffnet seine Seite als Panel neben dem Menü (HeroLayout), seine Links sind
 *  Kapitel darauf. Seiten ohne Inhalt zeigen vorerst Platzhalter (pages/Platzhalter.astro).
 *  Bewusst kurz gehalten, damit die Zeile im Hero-Menü kompakt bleibt.
 *  Das Menü öffnet beim mittleren Bereich (Produkt), darum steht er in der Mitte der Liste. */
export const navigation: NavSection[] = [
	// Alle häufigen Fragen an einer Stelle, durchsuchbar; Kapitel = Themen aus data/faq.ts.
	section('FAQ', '/faq', topics.map((t) => t.title)),
	// Branchenübliche Stufen (wie Notion, Slack, Vercel, Proton): Einstieg, Einzelne, Teams, Großkunden.
	// Enterprise vorerst ausgeblendet (tiers.ts); zum Aktivieren nach Business wieder einfügen.
	section('Preise', '/preise', ['Kostenlos', 'Pro', 'Business', 'Ersparnis']),
	// Kapitel der Produkt-Seite: das Panel scrollt dorthin. Zuerst wer sich kümmert (Platform,
	// stärkster Moment für kleine Firmen), dann Workspace, das darauf läuft. Der Assistent hat kein
	// eigenes Kapitel mehr, er zeigt sich in Platform und Workspace.
	// Compliance (DSGVO, Auftragsverarbeitung, Serverstandorte: Rechenzentrum, Self-Hosting) und
	// Open Source sind Gründe, Eigen zu vertrauen, darum stehen sie beim Produkt und nicht bei
	// den Pflichtangaben.
	section('Produkt', '/produkt', ['Platform', 'Workspace', 'Compliance', 'Open Source', 'Für Entwickler']),
	section('Rechtliches', '/rechtliches', ['Impressum', 'Datenschutz', 'AGB', 'AVV']),
	// Blog (Artikel und Vergleiche mit Microsoft 365, Google Workspace, Nextcloud …) vorerst
	// ausgeblendet: zum Aktivieren 'Blog' hinten anfügen und in UeberUns.astro das Kapitel einkommentieren.
	section('Über uns', '/ueber-uns', ['Vision', 'Team', 'Kontakt', 'Partner']),
];

/** Impressum und Datenschutz: auf dem Foto unten (LegalLinks) und mobil am Ende jeder Seite (PagePanel). */
export const legalLinks = [
	{ label: 'Impressum', href: '/rechtliches#impressum' },
	{ label: 'Datenschutz', href: '/rechtliches#datenschutz' },
];
