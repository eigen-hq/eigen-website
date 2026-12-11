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

/** Seiten mit Inhalt, in dem noch Angaben fehlen (z. B. Impressum mit Platzhaltern):
 *  bleiben aus dem Index, bis sie hier herausgenommen werden. */
const drafts = new Set(['/rechtliches', '/ueber-uns']);

/** Seite in Suchergebnissen und Sitemap: im Menü, mit eigenem Inhalt, nicht mehr Entwurf. */
const indexable = (path: string) => !!content[path] && !drafts.has(path);

export interface PageMeta {
	/** Tab-Titel und Titel in Suchergebnissen. */
	title: string;
	/** Text unter dem Titel in Suchergebnissen und Link-Vorschauen (etwa 150 Zeichen). */
	description: string;
	/** false: nicht in Suchergebnissen (Platzhalter, Anmelden, Registrieren). */
	index: boolean;
}

export const home: PageMeta = {
	title: 'Eigen – Deine Platform für deine eigene IT',
	description:
		'Ein Befehl installiert Eigen: Apps per Git-Push oder Docker deployen, dazu Mail mit eigener Domain, Kalender und Kontakte. Bei dir oder bei uns in Deutschland.',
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
		title: 'Produkt: Platform, Workspace und Open Source – Eigen',
		description:
			'Eigen Platform: Apps per Git-Push, Docker-Image oder aus dem Katalog, mit Domain und HTTPS. Eigen Workspace: Mail mit eigener Domain, Kalender und Kontakte. Open Source unter der AGPL-3.0.',
	},
	'/preise': {
		title: 'Preise: Kostenlos, Pro und Business – Eigen',
		description:
			'Eigen kostenlos starten: @eigen-mail Adresse, 100 GB Speicher, Platform und Workspace für bis zu 5 Personen. Mit eigener Domain ab 8 € pro Person.',
	},
	'/rechtliches': {
		title: 'Rechtliches: Impressum, Datenschutz und AGB – Eigen',
		description:
			'Impressum, Datenschutzerklärung und AGB von Eigen. Die Website setzt keine Cookies, nutzt kein Tracking und lädt nichts von Dritten.',
	},
	'/ueber-uns': {
		title: 'Über uns: Team aus Berlin – Eigen',
		description:
			'Eigen entsteht in Berlin: Robert Hofmann und Marcel Heidebrecht bauen Platform und Workspace von Grund auf selbst, der Code liegt offen auf GitHub.',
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
