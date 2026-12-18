/**
 * Datenbank der Website (needs.database, Postgres über Bun.sql). Nur die Warteliste: Adresse,
 * Plan, Bestätigung. new_plan: Plan, den eine schon bestätigte Adresse neu gewählt hat; gilt erst,
 * wenn sie den Link der Mail anklickt (api.ts). Kontaktanfragen werden nicht gespeichert, sie gehen nur per Mail raus.
 * waitlist_events: Verlauf ohne Personendaten (eingetragen, bestätigt, ausgetragen, unbestätigt
 * gelöscht; mit Plan), damit die Entwicklung der Warteliste sichtbar bleibt, auch wenn Einträge gelöscht werden.
 */
import { SQL } from 'bun';
import { config, databaseReady } from './config';

let db: SQL | null = null;
let ready: Promise<SQL> | null = null;

export function database(): Promise<SQL> {
	if (!databaseReady()) return Promise.reject(new Error('database not configured'));
	if (!ready) {
		db = new SQL(config.databaseUrl, { max: 5, idleTimeout: 30 });
		ready = db`
			CREATE TABLE IF NOT EXISTS waitlist (
				email text PRIMARY KEY,
				plan text NOT NULL,
				token text NOT NULL UNIQUE,
				created_at timestamptz NOT NULL DEFAULT now(),
				mailed_at timestamptz,
				confirmed_at timestamptz
			)
		`
			.then(() => db!`ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS new_plan text`)
			// kind: joined | confirmed | left | expired. confirmed: bei left, ob die Adresse bestätigt war.
			.then(() => db!`
				CREATE TABLE IF NOT EXISTS waitlist_events (
					id bigserial PRIMARY KEY,
					at timestamptz NOT NULL DEFAULT now(),
					kind text NOT NULL CHECK (kind IN ('joined', 'confirmed', 'left', 'expired')),
					plan text,
					confirmed boolean
				)
			`)
			.then(() => db!)
			.catch((error) => {
				// Beim nächsten Aufruf neu versuchen (Datenbank startet vielleicht gerade).
				ready = null;
				throw error;
			});
	}
	return ready;
}

/** Unbestätigte Einträge nach sieben Tagen löschen (Datenschutz: steht so in der Mail). */
export async function pruneUnconfirmed() {
	if (!databaseReady()) return;
	const sql = await database();
	await sql`
		WITH gone AS (
			DELETE FROM waitlist WHERE confirmed_at IS NULL AND created_at < now() - interval '7 days' RETURNING plan
		)
		INSERT INTO waitlist_events (kind, plan) SELECT 'expired', plan FROM gone
	`;
}
