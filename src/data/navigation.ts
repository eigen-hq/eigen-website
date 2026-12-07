export interface NavLink {
	label: string;
	href: string;
}

export interface NavGroup {
	title: string;
	links: NavLink[];
}

export interface NavSection {
	title: string;
	groups: NavGroup[];
}

const soon = '#';

/** Hauptmenü. Ziele ohne eigene Seite zeigen vorerst auf `#`. */
export const navigation: NavSection[] = [
	{
		title: 'Produkt',
		groups: [
			{
				title: 'Eigen Platform',
				links: [
					{ label: 'Console', href: soon },
					{ label: 'Selbst Hosting', href: soon },
				],
			},
			{
				title: 'Eigen Workspace',
				links: [
					{ label: 'Cloud', href: soon },
					{ label: 'Meetings', href: soon },
					{ label: 'Office', href: soon },
					{ label: 'Messages', href: soon },
					{ label: 'Mail', href: soon },
				],
			},
		],
	},
	{
		title: 'Vergleiche',
		groups: [
			{
				title: 'Workspace',
				links: [
					{ label: 'vs. Microsoft 365', href: soon },
					{ label: 'vs. Google Workspace', href: soon },
					{ label: 'vs. Proton', href: soon },
				],
			},
			{
				title: 'Platform',
				links: [
					{ label: 'vs. Nextcloud', href: soon },
					{ label: 'vs. openDesk', href: soon },
				],
			},
		],
	},
	{
		title: 'Preise',
		groups: [
			{
				title: 'Privat',
				links: [
					{ label: 'Kostenlos', href: soon },
					{ label: 'Plus', href: soon },
				],
			},
			{
				title: 'Teams',
				links: [
					{ label: 'Workspace', href: soon },
					{ label: 'Platform', href: soon },
					{ label: 'Öffentliche Verwaltung', href: soon },
				],
			},
		],
	},
	{
		title: 'Über uns',
		groups: [
			{
				title: 'Eigen',
				links: [
					{ label: 'Mission', href: soon },
					{ label: 'Team', href: soon },
					{ label: 'Karriere', href: soon },
				],
			},
			{
				title: 'Kontakt',
				links: [
					{ label: 'Presse', href: soon },
					{ label: 'Partner', href: soon },
					{ label: 'Support', href: soon },
				],
			},
		],
	},
	{
		title: 'Compliance',
		groups: [
			{
				title: 'Datenschutz',
				links: [
					{ label: 'DSGVO', href: soon },
					{ label: 'Auftragsverarbeitung', href: soon },
					{ label: 'Serverstandorte', href: soon },
				],
			},
			{
				title: 'Sicherheit',
				links: [
					{ label: 'Open Source (EUPL)', href: soon },
					{ label: 'Sicherheitsmeldungen', href: soon },
				],
			},
			{
				title: 'Rechtliches',
				links: [
					{ label: 'Impressum', href: soon },
					{ label: 'AGB', href: soon },
				],
			},
		],
	},
];
