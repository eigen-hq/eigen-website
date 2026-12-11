/**
 * Kontakt (Über uns → Kontakt, pages/Kontakt.astro, scripts/contact.ts).
 *
 * Bewusst nur für Anfragen (Umstieg, Angebot, Partnerschaft, Presse), kein Support: Hilfe bei
 * Problemen hat ein eigenes Kapitel am Ende der FAQ (/faq#support). Aufgebaut wie ein Sprachmodus (großer Kreis, einfach reden), aber
 * kein Agent im Gespräch: Wer hier schreibt, will eine offizielle Anfrage stellen und die
 * Nachricht selbst in der Hand haben. Darum landet Gesprochenes als Text in der Box darunter,
 * man liest es und schickt es selbst ab.
 *
 * Noch kein Backend. Solange `sendUrl` fehlt, öffnet „Senden“ das Mailprogramm mit der fertigen
 * Nachricht (deckt die Datenschutzerklärung unter „Kontakt per E-Mail“ schon ab). Solange
 * `transcribeUrl` fehlt, gibt es das Mikro nur in der Entwicklung (astro dev) mit Beispieltext,
 * auf der fertigen Seite ist es ausgeblendet.
 *
 * Transkription nur auf eigenem Server (z. B. Whisper bei uns in Deutschland), nie über die
 * Spracherkennung des Browsers: Chrome und Safari schicken die Aufnahme dafür an Google bzw.
 * Apple, die Website verspricht aber, nichts an Dritte zu geben. Bevor `sendUrl` oder
 * `transcribeUrl` gesetzt werden: Datenschutzerklärung (Rechtliches) um Formular und
 * Sprachaufnahme ergänzen.
 */

/** Adresse für Anfragen. Noch nicht eingerichtet: im Impressum darum noch als offene Angabe. */
export const contactEmail = 'kontakt@eigen-platform.com';

/** POST JSON { email, message } → 2xx. null: Mailprogramm öffnen. */
export const sendUrl: string | null = null;

/** POST multipart (Feld „audio“) → JSON { text }: Gesprochenes als aufgeräumter Text. */
export const transcribeUrl: string | null = null;

/** Längste Aufnahme in Sekunden, danach hört das Mikro von selbst auf. */
export const maxRecordSeconds = 120;
