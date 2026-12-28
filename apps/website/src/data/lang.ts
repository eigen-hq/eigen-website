/**
 * Sprache dieses Baus: Deutsch unter „/“, Englisch unter „/en“ (packages/words). Texte und Links
 * stehen in den Quellen deutsch; hier nur, was sich nicht als Text ersetzen lässt.
 */
export const lang: 'de' | 'en' = import.meta.env.EIGEN_LANG === 'en' ? 'en' : 'de';
export const other = lang === 'en' ? 'de' : 'en';
/** Startseite. */
export const homePath = lang === 'en' ? '/en' : '/';
