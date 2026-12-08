export interface NavLink {
	label: string;
	href: string;
}

/** Gruppe ohne `title` → Links stehen direkt unter dem Bereich. */
export interface NavGroup {
	title?: string;
	href?: string;
	links: NavLink[];
}

export interface NavSection {
	title: string;
	href: string;
	groups: NavGroup[];
}

const soon = '#';

/** Hauptmenü. Bereiche, Gruppen und Links sind alle klickbar; ohne eigene Seite vorerst `#`. */
export const navigation: NavSection[] = [
	{
		title: 'Produkt',
		href: soon,
		groups: [
			{
				title: 'Eigen Platform',
				href: soon,
				links: [
					{ label: 'Console', href: soon },
					{ label: 'Selbst Hosting', href: soon },
				],
			},
			{
				title: 'Eigen Workspace',
				href: soon,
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
		href: soon,
		groups: [
			{
				title: 'Workspace',
				href: soon,
				links: [
					{ label: 'vs. Microsoft 365', href: soon },
					{ label: 'vs. Google Workspace', href: soon },
					{ label: 'vs. Proton', href: soon },
					{ label: 'vs. Nextcloud', href: soon },
					{ label: 'vs. openDesk', href: soon },
				],
			},
			{
				title: 'Platform',
				href: soon,
				links: [
					{ label: 'vs. Heroku', href: soon },
					{ label: 'vs. Coolify', href: soon },
					{ label: 'vs. Portainer', href: soon },
				],
			},
		],
	},
	{
		title: 'Preise',
		href: soon,
		groups: [
			{
				title: 'Teams',
				href: soon,
				links: [
					{ label: 'Kostenlos', href: soon },
					{ label: 'Plus', href: soon },
				],
			},
			{
				title: 'Enterprise',
				href: soon,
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
		href: soon,
		groups: [
			{
				links: [
					{ label: 'Vision', href: soon },
					{ label: 'Team', href: soon },
					{ label: 'Karriere', href: soon },
					{ label: 'Kontakt', href: soon },
					{ label: 'Partner', href: soon },
				],
			},
		],
	},
	{
		title: 'Compliance',
		href: soon,
		groups: [
			{
				title: 'Datenschutz',
				href: soon,
				links: [
					{ label: 'DSGVO', href: soon },
					{ label: 'Auftragsverarbeitung', href: soon },
					{ label: 'Serverstandorte', href: soon },
				],
			},
			{
				title: 'Sicherheit',
				href: soon,
				links: [
					{ label: 'Open Source', href: soon },
				],
			},
			{
				title: 'Rechtliches',
				href: soon,
				links: [
					{ label: 'Impressum', href: soon },
					{ label: 'Datenschutzerklärung', href: soon },
					{ label: 'AGB', href: soon },
				],
			},
		],
	},
];
