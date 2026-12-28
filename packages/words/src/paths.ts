/**
 * Adressen der englischen Seiten. Links in den Quellen stehen immer deutsch da, der englische Bau
 * setzt sie um (index.ts); der Server nimmt dieselbe Liste für seine Weiterleitungen und Mails.
 */
export const paths: Record<string, string> = {
	'/produkt': '/en/product',
	'/preise': '/en/pricing',
	'/faq': '/en/faq',
	'/rechtliches': '/en/legal',
	'/ueber-uns': '/en/about',
	'/signin': '/en/signin',
	'/signup': '/en/signup',
	'/warteliste': '/en/waitlist',
};

/** Kapitel. Wo das Menü den Anker aus der Beschriftung bildet (slug), muss er zu deren Übersetzung passen. */
export const anchors: Record<string, string> = {
	impressum: 'imprint',
	datenschutz: 'privacy',
	agb: 'terms',
	avv: 'dpa',
	kostenlos: 'free',
	ersparnis: 'savings',
	verwaltung: 'admin',
	'fuer-entwickler': 'for-developers',
	kontakt: 'contact',
	partner: 'partners',
	// Entwicklerseite
	dienste: 'services',
	betrieb: 'operations',
	katalog: 'catalog',
};

/** Deutsche Adresse (mit Anker und Abfrage) → englische. */
export function toEnglish(address: string) {
	const [, path, query = '', hash = ''] = /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/.exec(address)!;
	const page = path === '/' ? '/en' : (paths[path!] ?? path);
	return `${page}${query}${hash && `#${anchors[hash] ?? hash}`}`;
}

const back = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([a, b]) => [b, a]));
const germanPaths: Record<string, string> = { ...back(paths), '/en': '/', '/en/': '/' };
const germanAnchors = back(anchors);

/** Dieselbe Stelle in der anderen Sprache. */
export function counterpart(address: string) {
	if (!/^\/en(?=[/?#]|$)/.test(address)) return toEnglish(address);
	const [, path, query = '', hash = ''] = /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/.exec(address)!;
	return `${germanPaths[path!] ?? '/'}${query}${hash && `#${germanAnchors[hash] ?? hash}`}`;
}
