import type { APIRoute } from 'astro';
import { home, indexedPaths, metaFor } from '../data/pages';
import { navigation } from '../data/navigation';
import { homePath } from '../data/lang';
import { euro, free, tiers } from '../data/tiers';

/**
 * llms.txt (llmstxt.org): kurze Zusammenfassung der Website in Markdown für KI-Assistenten und
 * Antwortmaschinen. Aus denselben Daten wie Titel, Beschreibungen und Preise, bleibt also aktuell.
 */
const price = (p: (typeof tiers)[number]['price']) =>
	p.text ??
	[
		p.perPerson && `${euro(p.perPerson)} pro Person und Monat`,
		p.people && `mindestens ${p.people} Personen`,
		p.cap && `höchstens ${euro(p.cap)} im Monat`,
	]
		.filter(Boolean)
		.join(', ');

export const GET: APIRoute = ({ site }) => {
	const url = (path: string) => new URL(path, site).href;
	const pages = indexedPaths
		.filter((path) => path !== homePath)
		.map((path) => {
			const section = navigation.find((s) => s.href === path);
			const meta = metaFor(path, section?.title ?? path);
			return `- [${section?.title ?? path}](${url(path)}): ${meta.description}`;
		});
	// Kostenlos steht nicht in tiers (eigener Block auf der Preisseite), Text wie in der Beschreibung von /preise.
	const plans = [
		`- Kostenlos: ${euro(0)}. @eigen-mail Adresse, ${free.storage} Speicher, Platform und Workspace für bis zu ${free.people} Personen.`,
		...tiers.map((t) => `- ${t.title}: ${price(t.price)}. ${t.base ? `Alles aus ${t.base}, dazu: ` : ''}${t.benefits.map((b) => b.text).join(', ')}.`),
	];

	const body = `# Eigen

> ${home.description}

Eigen ist die IT-Abteilung kleiner Unternehmen als Produkt, Ende zu Ende, ohne dafür Leute einzustellen: Konten, Zugänge, Mail mit eigener Domain, Kalender, Kontakte, Dateien und Office (Workspace), dazu eigene Apps per Git-Push oder Docker (Platform). Gehostet in Deutschland oder auf eigenen Servern, Open Source auf GitHub.

## Seiten

${pages.join('\n')}

## Pläne

${plans.join('\n')}

## Links

- [Eigen für Entwickler](https://developer.eigen-platform.com/): Apps auf Eigen bauen, Manifest cell.yaml, Dienste und Betrieb.
- [Quellcode auf GitHub](https://github.com/eigen-hq)
`;
	return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
