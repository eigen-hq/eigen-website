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
import { homePath } from './lang';
import { navigation } from './navigation';
import { euro, free, tiers } from './tiers';

/** Der günstigste bezahlte Tarif pro Person. */
const from = Math.min(...tiers.flatMap((t) => t.price.perPerson ?? []));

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

/** Startseite: sichtbar nur „Dein Eigen“ mit dem Rad (bleibt clean). Was Eigen ist, steht darum hier:
 *  Eigen ersetzt die IT-Abteilung, als offene Software, die der Firma gehört (Vision, Über uns).
 *  Titel und Beschreibung für Suchergebnisse, claim als unsichtbarer Satz in der Überschrift
 *  (HeroWords, für Screenreader und Suchmaschinen). Suchbegriffe je Seite: docs/seo-keywords.md. */
export const home: PageMeta & { claim: string } = {
	title: 'Eigen – Die komplette IT-Plattform für kleine Unternehmen',
	description:
		'Konten, Zugänge, Mail mit eigener Domain, Backups und Updates in einer Plattform: Eigen ersetzt die IT-Abteilung, ohne zusätzliches Personal. Open Source.',
	claim: 'die komplette IT-Plattform für kleine Unternehmen.',
	index: true,
};

/** Texte für Seiten mit eigenem Inhalt (aus ihrem Inhalt zusammengefasst). */
const written: Record<string, Omit<PageMeta, 'index'>> = {
	'/faq': {
		title: 'FAQ: Fragen zu IT, Daten und Kosten – Eigen',
		description:
			'Was Eigen übernimmt, wo die Daten liegen, Mail mit eigener Domain, Selbst-Hosten, Pläne, Bezahlung und Kündigung: Antworten auf häufige Fragen.',
	},
	'/produkt': {
		title: 'Produkt: die ganze IT an einem Ort – Eigen',
		description:
			'Eigen übernimmt Konten, Zugänge, Mailserver, Backups und Updates. Dazu Eigen Workspace mit Mail, Kalender, Cloud-Speicher und Office für das ganze Team.',
	},
	'/preise': {
		title: `Preise: kostenlos starten, ab ${euro(from)} pro Person – Eigen`,
		description:
			`Kostenlose E-Mail-Adresse mit ${free.storage} Speicher, Platform und Workspace für bis zu ${free.people} Personen. Mit eigener Domain ab ${euro(from)} pro Person, monatlich kündbar.`,
	},
	'/rechtliches': {
		title: 'Rechtliches: Impressum, Datenschutz, AGB und AVV – Eigen',
		description:
			'Impressum, Datenschutzerklärung, AGB und AVV von Eigen. Die Website setzt keine Cookies, lädt nichts von Dritten und zählt Besuche nur auf dem eigenen Server.',
	},
	'/ueber-uns': {
		title: 'Über uns: digitale Souveränität aus Berlin – Eigen',
		description:
			'Software gehört denen, die sie nutzen: eigene IT statt gemieteter. Robert Hofmann und Marcel Heidebrecht bauen Eigen in Berlin, offen auf GitHub.',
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
			`Kostenlose Eigen Mail-Adresse mit ${free.storage} Speicher, inklusive Eigen Workspace mit Cloud, Meetings, Office und Messages.`,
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

/** Letzte inhaltliche Änderung je Seite (Sitemap, lastmod), auch an Titel oder Beschreibung. Bei
 *  jeder solchen Änderung das Datum nachziehen: Google nutzt lastmod nur, solange es stimmt. Ohne
 *  Eintrag steht kein Datum in der Sitemap (das Build-Image hat keinen Git-Verlauf). */
export const updated: Record<string, string> = {
	[homePath]: '2026-12-19',
	'/faq': '2026-12-20',
	'/preise': '2026-12-19',
	'/produkt': '2026-12-20',
	'/rechtliches': '2026-12-18',
	'/ueber-uns': '2026-12-19',
};

/** Pfade für die Sitemap: Home und jede Seite mit eigenem Inhalt. */
export const indexedPaths = [homePath, ...navigation.filter((s) => indexable(s.href)).map((s) => s.href)];
