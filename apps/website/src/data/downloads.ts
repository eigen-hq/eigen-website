export interface DownloadLink {
	label: string;
	href: string;
}

export interface DownloadPlatform {
	id: 'windows' | 'mac' | 'linux' | 'ios' | 'android';
	/** Gerät, auf dem die Plattform angeboten wird (erkannt am Gerät, nicht an der Fensterbreite). */
	device: 'desktop' | 'mobile';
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
			{ label: 'x64', href: soon /* eigen-windows-x64.exe */ },
			{ label: 'ARM64', href: soon /* eigen-windows-arm64.exe */ },
			{ label: 'Store', href: soon /* Microsoft Store */ },
		],
	},
	{
		id: 'mac',
		device: 'desktop',
		label: 'Mac',
		variants: [
			{ label: 'ARM', href: soon /* eigen-macos-arm64.dmg */ },
			{ label: 'Intel', href: soon /* eigen-macos-x64.dmg */ },
			{ label: 'App Store', href: soon /* Mac App Store */ },
		],
	},
	{
		id: 'linux',
		device: 'desktop',
		label: 'Linux',
		variants: [
			{ label: 'AppImage', href: soon /* eigen-linux-x86_64.AppImage */ },
			{ label: '.deb', href: soon /* eigen-linux-amd64.deb */ },
			{ label: '.rpm', href: soon /* eigen-linux-x86_64.rpm */ },
		],
	},
	{
		id: 'ios',
		device: 'mobile',
		label: 'Apple',
		name: 'iPhone und iPad',
		href: soon /* App Store */,
	},
	{
		id: 'android',
		device: 'mobile',
		label: 'Android',
		href: soon /* Google Play */,
	},
];
