/**
 * Einstellungen aus der Umgebung. Fehlt etwas, startet der Server trotzdem: Die Seiten laufen
 * immer, die API sagt dann 503 und die Seite fällt auf ihr Verhalten ohne Backend zurück
 * (Kontakt: Mailprogramm). So bleibt jeder Commit auf main auslieferbar, auch bevor Datenbank
 * und Mail auf der Zelle eingeschaltet sind.
 *
 * Auf Eigen (Manifest der App eigen-website):
 *   DATABASE_URL                      needs.database (Postgres)
 *   SMTP_HOST, SMTP_PORT, SMTP_USER   needs.mail: {{ .mail.host }}, {{ .mail.port }}, {{ .mail.username }}
 *   SMTP_PASSWORD                     Secret {{ .mail.secretName }}, Schlüssel password
 *   MAIL_FROM                         {{ .mail.from }} (der Server der Zelle nimmt nur genau diese Adresse)
 *   CONTACT_TO                        wohin Kontaktanfragen gehen (Standard contact@eigen-platform.com)
 *   WAITLIST_COUNT_ACCESS             Schlüssel für GET /api/waitlist/count (leer: Route aus)
 *   HOSTING_ACCESS                    Schlüssel für /api/hosting (Programm provision in eigen-hosting; leer: Route aus)
 *   PAYMENT                           wie bezahlt wird (payments.ts): invoice (Standard) oder test
 */
const env = process.env;

export const config = {
	port: Number(env.PORT || 8080),
	site: env.SITE || 'website',
	root: env.STATIC_ROOT || '/srv',
	/** Öffentliche Adresse der Website, für Links in Mails. */
	publicUrl: (env.PUBLIC_URL || 'https://eigen-platform.com').replace(/\/$/, ''),
	/** Seiten anderer Herkunft, die die API aufrufen dürfen (Website-Panels auf der Developer-Seite). */
	origins: (env.ALLOWED_ORIGINS || 'https://developer.eigen-platform.com,http://localhost:4320,http://localhost:4321')
		.split(',')
		.map((o) => o.trim())
		.filter(Boolean),
	databaseUrl: env.DATABASE_URL || '',
	mail: {
		host: env.SMTP_HOST || '',
		port: Number(env.SMTP_PORT || 2525),
		user: env.SMTP_USER || '',
		password: env.SMTP_PASSWORD || '',
		from: env.MAIL_FROM || env.SMTP_USER || '',
	},
	contactTo: env.CONTACT_TO || 'contact@eigen-platform.com',
	/** Schlüssel für die Anzahl der Warteliste (Anzeige im Büro). Leer: Route gibt es nicht. */
	waitlistCountToken: env.WAITLIST_COUNT_ACCESS || '',
	/** Schlüssel des Programms, das gebuchte Rechner startet (eigen-hosting, provision). Leer: Route gibt es nicht. */
	hostingToken: env.HOSTING_ACCESS || '',
	payment: env.PAYMENT || 'invoice',
};

export const mailReady = () => Boolean(config.mail.host && config.mail.from);
export const databaseReady = () => Boolean(config.databaseUrl);
