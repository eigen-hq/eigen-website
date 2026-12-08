export interface DownloadLink {
	label: string;
	href: string;
}

export interface DownloadPlatform {
	id: 'windows' | 'mac' | 'linux';
	/** Kurz und etwa gleich breit (Mac / Linux / Win): Varianten-Reihen teilen sich eine Spalte. */
	label: string;
	/** Voller Name für Screenreader, falls `label` abgekürzt ist. */
	name?: string;
	/** Direkter Installer. Fehlt er, wählt man aus `variants` (zweite Wortreihe im Hero). */
	href?: string;
	variants?: DownloadLink[];
}

// PLATZHALTER: echte Installer-URLs fehlen noch. Geplante Dateien stehen jeweils dahinter.
const soon = '#';

/** Desktop-Downloads für den Hero („Herunterladen“). Jede Plattform hat eine zweite Wortreihe.
 *  Linux: die gängigsten Formate (Debian/Ubuntu, Fedora/openSUSE, distributionsunabhängig). */
export const downloads: DownloadPlatform[] = [
	{
		id: 'windows',
		label: 'Win',
		name: 'Windows',
		variants: [
			{ label: 'x64', href: soon /* eigen-windows-x64.exe */ },
			{ label: 'ARM64', href: soon /* eigen-windows-arm64.exe */ },
		],
	},
	{
		id: 'mac',
		label: 'Mac',
		variants: [
			{ label: 'ARM', href: soon /* eigen-macos-arm64.dmg */ },
			{ label: 'Intel', href: soon /* eigen-macos-x64.dmg */ },
		],
	},
	{
		id: 'linux',
		label: 'Linux',
		variants: [
			{ label: 'AppImage', href: soon /* eigen-linux-x86_64.AppImage */ },
			{ label: '.deb', href: soon /* eigen-linux-amd64.deb */ },
			{ label: '.rpm', href: soon /* eigen-linux-x86_64.rpm */ },
		],
	},
];
