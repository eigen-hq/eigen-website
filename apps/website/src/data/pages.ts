/**
 * Seiten der Website mit Titel und Beschreibung für Suchmaschinen und Link-Vorschauen
 * (Base.astro), dazu welche davon in die Sitemap gehören (sitemap.xml.ts).
 * Seiten ohne eigenen Inhalt zeigen Platzhalter (pages/Platzhalter.astro): Sie bleiben aus dem
 * Index, bis hier eine Komponente für sie steht – dann zählen sie automatisch mit.
 */
import Faq from '../components/pages/Faq.astro';
import Preise from '../components/pages/Preise.astro';
import Produkt from '../components/pages/Produkt.astro';
import Rechtliches from '../components/pages/Rechtliches.astro';
import UeberUns from '../components/pages/UeberUns.astro';
import { navigation } from './navigation';

/** Eigener Inhalt je Menü-Seite; die übrigen zeigen vorerst Platzhalter. */
export const content: Record<string, typeof Produkt> = { '/faq': Faq, '/produkt': Produkt, '/preise': Preise, '/rechtliches': Rechtliches, '/ueber-uns': UeberUns };

/** Seite in Suchergebnissen und Sitemap: im Menü und mit eigenem Inhalt. */
const indexable = (path: string) => !!content[path];

export interface PageMeta {
	/** Tab-Titel und Titel in Suchergebnissen. */
	title: string;
	/** Text unter dem Titel in Suchergebnissen und Link-Vorschauen (etwa 150 Zeichen). */
	description: string;
	/** false: nicht in Suchergebnissen (Platzhalter, Anmelden, Registrieren). */
	index: boolean;
}

export const home: PageMeta = {
	title: 'Eigen – Die Platform für die eigene IT',
	description:
		'Ein Befehl installiert Eigen: Apps per Git-Push oder Docker deployen, dazu Mail mit eigener Domain, Kalender und Kontakte. Auf eigenen Servern oder bei uns in Deutschland.',
	index: true,
};

/** Texte für Seiten mit eigenem Inhalt (aus ihrem Inhalt zusammengefasst). */
const written: Record<string, Omit<PageMeta, 'index'>> = {
	'/faq': {
		title: 'FAQ: häufige Fragen zu Plänen und Abrechnung – Eigen',
		description:
			'Antworten auf häufige Fragen zu Eigen: was als Person zählt, was in welchem Plan steckt, wie bezahlt wird, Planwechsel und Kündigung. Durchsuchbar.',
	},
	'/produkt': {
		title: 'Produkt: Platform und Workspace – Eigen',
		description:
			'Konten, Zugänge und Updates ohne IT-Abteilung, Mail und Kalender unter eigener Domain in den Apps, die schon da sind, gesteuert mit der KI nach Wahl. Open Source.',
	},
	'/preise': {
		title: 'Preise: Kostenlos, Pro und Business – Eigen',
		description:
			'Eigen kostenlos starten: @eigen-mail Adresse, 100 GB Speicher, Platform und Workspace für bis zu 5 Personen. Mit eigener Domain ab 8 € pro Person.',
	},
	'/rechtliches': {
		title: 'Rechtliches: Impressum, Datenschutz, AGB und AVV – Eigen',
		description:
			'Impressum, Datenschutzerklärung, AGB und AVV von Eigen. Die Website setzt keine Cookies, nutzt kein Tracking und lädt nichts von Dritten.',
	},
	'/ueber-uns': {
		title: 'Über uns: Vision und Team aus Berlin – Eigen',
		description:
			'Software gehört denen, die sie nutzen. Robert Hofmann und Marcel Heidebrecht bauen Eigen in Berlin, Platform und Workspace offen auf GitHub.',
	},
	'/signin': {
		title: 'Anmelden – Eigen',
		description: 'Bei Eigen anmelden: mit Passkey, Google, Microsoft, Apple oder Magic-Link per E-Mail.',
	},
	'/warteliste': {
		title: 'Warteliste – Eigen',
		description: 'Eigen startet in Kürze. Auf die Warteliste setzen und als Erstes erfahren, wann es losgeht.',
	},
	'/signup': {
		title: 'Registrieren – Eigen',
		description:
			'Kostenlose Eigen Mail-Adresse mit 100 GB Speicher, inklusive Eigen Workspace mit Cloud, Meetings, Office und Messages.',
	},
};

/** Titel und Beschreibung einer Seite (Pfad wie /produkt). */
export function metaFor(path: string, title: string): PageMeta {
	const section = navigation.find((s) => s.href === path);
	const text = written[path];
	return {
		title: text?.title ?? `${title} – Eigen`,
		description: text?.description ?? `${title} bei Eigen: ${section?.links.map((l) => l.label).join(', ')}.`,
		index: !!section && indexable(path),
	};
}

/** Pfade für die Sitemap: Home und jede Seite mit eigenem Inhalt. */
export const indexedPaths = ['/', ...navigation.filter((s) => indexable(s.href)).map((s) => s.href)];
