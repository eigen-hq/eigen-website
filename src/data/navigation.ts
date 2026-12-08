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

const soon = '#';

/** Hauptmenü: Bereiche und ihre Links, beide klickbar; ohne eigene Seite vorerst `#`.
 *  Bereiche mit Seite öffnen sie als Panel neben dem Menü (HeroLayout), ihre Links sind
 *  Kapitel darauf (`/seite#kapitel`).
 *  Bewusst kurz gehalten, damit die Zeile im Hero-Menü kompakt bleibt.
 *  Das Menü öffnet beim mittleren Bereich (Produkt), darum steht er in der Mitte der Liste. */
export const navigation: NavSection[] = [
	{
		title: 'Vergleiche',
		href: soon,
		links: [
			// Abwechselnd Workspace- und Platform-Alternative (Workspace hat zwei mehr → Ende).
			{ label: 'Microsoft 365', href: soon },
			{ label: 'Heroku', href: soon },
			{ label: 'Google Workspace', href: soon },
			{ label: 'Coolify', href: soon },
			{ label: 'Proton', href: soon },
			{ label: 'Portainer', href: soon },
			{ label: 'Nextcloud', href: soon },
			{ label: 'openDesk', href: soon },
		],
	},
	{
		title: 'Preise',
		href: soon,
		links: [
			// Branchenübliche Stufen (wie Notion, Slack, Vercel, Proton): Einstieg, Einzelne, Teams, Großkunden.
			{ label: 'Free', href: soon },
			{ label: 'Pro', href: soon },
			{ label: 'Business', href: soon },
			{ label: 'Enterprise', href: soon },
		],
	},
	{
		title: 'Produkt',
		href: '/produkt',
		links: [
			// Kapitel der Produkt-Seite: das Panel scrollt dorthin.
			{ label: 'Platform', href: '/produkt#platform' },
			{ label: 'Workspace', href: '/produkt#workspace' },
		],
	},
	{
		title: 'Compliance',
		href: soon,
		links: [
			{ label: 'DSGVO', href: soon },
			{ label: 'Serverstandorte', href: soon },
			{ label: 'Open Source', href: soon },
			{ label: 'Impressum', href: soon },
			{ label: 'Datenschutz', href: soon },
			{ label: 'AGB', href: soon },
		],
	},
	{
		title: 'Über uns',
		href: soon,
		links: [
			{ label: 'Vision', href: soon },
			{ label: 'Team', href: soon },
			{ label: 'Kontakt', href: soon },
			{ label: 'Partner', href: soon },
		],
	},
];
