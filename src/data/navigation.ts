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
 *  Bewusst kurz gehalten, damit die Zeile im Hero-Menü kompakt bleibt. */
export const navigation: NavSection[] = [
	{
		title: 'Produkt',
		href: soon,
		links: [
			{ label: 'Platform', href: soon },
			{ label: 'Workspace', href: soon },
		],
	},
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
			{ label: 'Free', href: soon },
			{ label: 'Premium', href: soon },
			{ label: 'Super AI', href: soon },
			{ label: 'Enterprise', href: soon },
		],
	},
	{
		title: 'Über uns',
		href: soon,
		links: [
			{ label: 'Vision', href: soon },
			{ label: 'Team', href: soon },
			{ label: 'Karriere', href: soon },
			{ label: 'Kontakt', href: soon },
			{ label: 'Partner', href: soon },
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
];
