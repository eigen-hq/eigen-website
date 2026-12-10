/**
 * Vor dem Start: Eigen ist noch in Entwicklung, Anmelden und Registrieren gehen noch nicht.
 * Solange prelaunch gilt, führen Anmelden, Registrieren und die Pläne (Preise) zur Warteliste
 * (/warteliste, im Hero „Early Access“). Die Seiten /signin und /signup bleiben gebaut und leiten
 * dorthin weiter. Zum Start auf false setzen: dann gelten wieder Anmelden und Registrieren.
 */
export const prelaunch = true;

export const waitlistPath = '/warteliste';

/** Ziel eines Konto-Links: vor dem Start die Warteliste, Anker (Plan wie #pro) bleibt erhalten. */
export function accountHref(href: string) {
	return prelaunch ? href.replace(/^\/(signin|signup)(?=#|$)/, waitlistPath) : href;
}
