/**
 * Wo die API der Website liegt (apps/server, /api). Auf der Website selbst relativ. Die
 * Developer-Seite bindet Website-Panels ein (Warteliste, Kontakt) und ruft die API dann über die
 * Adresse der Website auf (EIGEN_SITE setzt apps/developers/astro.config.mjs; lokal zeigt
 * PUBLIC_WEBSITE_URL auf den Dev-Server der Website). Antwortet die API nicht (lokal unter
 * astro dev, oder solange auf der Zelle Datenbank und Mail fehlen), fallen Warteliste und
 * Kontakt zurück: scripts/waitlist.ts, scripts/contact.ts.
 */
const website = (import.meta.env.PUBLIC_WEBSITE_URL ?? 'https://eigen-platform.com').replace(/\/$/, '');
export const apiBase = import.meta.env.EIGEN_SITE === 'developers' ? website : '';
