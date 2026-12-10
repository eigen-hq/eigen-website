/**
 * Vor dem Start: Eigen ist noch in Entwicklung, Anmelden und Registrieren gehen noch nicht.
 * Solange prelaunch gilt, zeigen /signin und /signup ihre Seiten wie gebaut, aber jeder Klick dort
 * (Passkey, Anbieter, Magic-Link, „Mit Eigen starten“) führt zur Warteliste (/warteliste, im Hero
 * „Early Access“), mit schon eingegebener Mail-Adresse und gewähltem Plan (scripts/auth.ts).
 * Zum Start auf false setzen: dann gilt wieder Anmelden und Registrieren, die Warteliste entfällt.
 */
export const prelaunch = true;
export const waitlistPath = '/warteliste';
/** Mail-Adresse von Anmelden/Registrieren für die Warteliste (sessionStorage). */
export const waitlistEmailKey = 'eigen-waitlist-email';
