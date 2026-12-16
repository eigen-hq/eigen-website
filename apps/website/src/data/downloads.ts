export interface DownloadLink {
	label: string;
	/** Fehlt, solange es die Datei noch nicht gibt: im Hero steht dann „Coming soon“ statt des Icons. */
	href?: string;
}

export interface DownloadPlatform {
	id: 'windows' | 'mac' | 'linux' | 'ios' | 'android';
	/** Gerät, auf dem die Plattform angeboten wird (erkannt am Gerät, nicht an der Fensterbreite). */
	device: 'desktop' | 'mobile';
	/** Kurz und etwa gleich breit (Mac / Linux / Win): Varianten-Reihen teilen sich eine Spalte. */
	label: string;
	/** Voller Name für Screenreader, falls `label` abgekürzt ist. */
	name?: string;
	/** Direkter Installer. Fehlt er, wählt man aus `variants` (zweite Wortreihe im Hero); ohne
	 *  beides steht „Coming soon“ am Wort. */
	href?: string;
	variants?: DownloadLink[];
}

// Noch keine Apps: ohne `href` zeigt der Hero „Coming soon“ statt eines Links ins Leere (Links,
// die einen Download versprechen und nichts liefern, wertet Google als irreführend). Geplante
// Dateien stehen jeweils dahinter.

/** Downloads für den Hero („Herunterladen“).
 *  Desktop: jede Plattform hat eine zweite Wortreihe; Windows und Mac zusätzlich über ihren Store.
 *  Linux: die gängigsten Formate (Debian/Ubuntu, Fedora/openSUSE, distributionsunabhängig).
 *  Mobil (Handy/Tablet): nur die beiden App-Stores, direkt verlinkt. */
export const downloads: DownloadPlatform[] = [
	{
		id: 'windows',
		device: 'desktop',
		label: 'Win',
		name: 'Windows',
		variants: [
			{ label: 'x64' /* eigen-windows-x64.exe */ },
			{ label: 'ARM64' /* eigen-windows-arm64.exe */ },
			{ label: 'Store' /* Microsoft Store */ },
		],
	},
	{
		id: 'mac',
		device: 'desktop',
		label: 'Mac',
		variants: [
			{ label: 'ARM' /* eigen-macos-arm64.dmg */ },
			{ label: 'Intel' /* eigen-macos-x64.dmg */ },
			{ label: 'App Store' /* Mac App Store */ },
		],
	},
	{
		id: 'linux',
		device: 'desktop',
		label: 'Linux',
		variants: [
			{ label: 'AppImage' /* eigen-linux-x86_64.AppImage */ },
			{ label: '.deb' /* eigen-linux-amd64.deb */ },
			{ label: '.rpm' /* eigen-linux-x86_64.rpm */ },
		],
	},
	{
		id: 'ios',
		device: 'mobile',
		label: 'Apple',
		name: 'iPhone und iPad',
		// href: App Store
	},
	{
		id: 'android',
		device: 'mobile',
		label: 'Android',
		// href: Google Play
	},
];
