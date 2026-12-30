import { homePath } from '../../../website/src/data/lang';

/**
 * Adressen der Website (apps/website, eigen-platform.com). Lokal zeigt PUBLIC_WEBSITE_URL auf deren
 * Dev-Server (.env.development), sonst die echte Domain. Pfade wie auf der Website
 * (data/navigation.ts, data/launch.ts).
 */
export const website = (import.meta.env.PUBLIC_WEBSITE_URL ?? 'https://eigen-platform.com').replace(/\/$/, '');

/** Startseite der Website in der Sprache dieser Seite. */
export const websiteHome = new URL(homePath, website).href;

export const waitlist = `${website}/warteliste`;

export const legalLinks = [
	{ label: 'Impressum', href: `${website}/rechtliches#impressum` },
	{ label: 'Datenschutz', href: `${website}/rechtliches#datenschutz` },
];

/** Die Doku der Plattform (eigen-platform, docs/site): Deutsch unter /de/, Englisch ohne. */
export const docs = `https://get.eigen-platform.com/docs/${homePath === '/' ? 'de/' : ''}`;
