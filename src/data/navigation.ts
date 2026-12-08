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
	// Lohnt sich das, und was ändert sich beim Wechsel? Vergleich mit allen Alternativen auf
	// einer Seite (Microsoft 365, Heroku, Google Workspace, Coolify, Proton, Portainer,
	// Nextcloud, openDesk; Ersparnis dort bzw. bei Preise), Umstieg und allgemeine Fragen.
	// Fragen zu Preisen bzw. DSGVO stehen bei Preise bzw. Compliance.
	// Sammelbereich: später kommen hier auch Changelog und Status dazu.
	section('Mehr', '/mehr', ['Vergleich', 'Umstieg', 'FAQ', 'Blog']),
	// Branchenübliche Stufen (wie Notion, Slack, Vercel, Proton): Einstieg, Einzelne, Teams, Großkunden.
	section('Preise', '/preise', ['Free', 'Pro', 'Business', 'Enterprise']),
	// Kapitel der Produkt-Seite: das Panel scrollt dorthin.
	section('Produkt', '/produkt', ['Platform', 'Workspace']),
	section('Compliance', '/compliance', ['DSGVO', 'Serverstandorte', 'Open Source', 'Impressum', 'Datenschutz', 'AGB']),
	section('Über uns', '/ueber-uns', ['Vision', 'Team', 'Kontakt', 'Partner']),
];
