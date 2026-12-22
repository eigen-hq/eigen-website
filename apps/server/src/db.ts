/**
 * Datenbank der Website (needs.database, Postgres über Bun.sql). Die Warteliste: Adresse,
 * Plan, Bestätigung. new_plan: Plan, den eine schon bestätigte Adresse neu gewählt hat; gilt erst,
 * wenn sie den Link der Mail anklickt (api.ts). Kontaktanfragen werden nicht gespeichert, sie gehen nur per Mail raus.
 * waitlist_events: Verlauf ohne Personendaten (eingetragen, bestätigt, ausgetragen, unbestätigt
 * gelöscht; mit Plan), damit die Entwicklung der Warteliste sichtbar bleibt, auch wenn Einträge gelöscht werden.
 * Dazu die gebuchten Rechner (machinesSchema unten).
 */
import { SQL } from 'bun';
import { config, databaseReady } from './config';

/**
 * Rechner dazubuchen (cells.ts). cells: die Zellen, die wir betreiben, mit den Adressen, die
 * bestellen dürfen; vom Schlüssel der Zelle nur der Hash. bookings: Anfrage aus der Console, noch
 * keine Bestellung; mit kind = budget setzt sie den Betrag, bis zu dem die Zelle selbst bucht
 * (cells.budget). request: Kennung der Zelle, damit zweimal gefragt nur einmal bucht. booking_links: Link aus der Mail, vom Schlüssel darin nur der Hash. machines:
 * Bestellung und wie weit der Rechner ist; join_key steht hier nur, bis das Programm ihn holt und
 * den Rechner startet, höchstens eine Stunde.
 */
const machinesSchema = `
	CREATE TABLE IF NOT EXISTS cells (
		name text PRIMARY KEY,
		company text NOT NULL,
		contacts text[] NOT NULL,
		files text,
		token_hash text NOT NULL UNIQUE,
		budget numeric(10,2),
		budget_by text,
		created_at timestamptz NOT NULL DEFAULT now(),
		ended_at timestamptz
	);
	CREATE TABLE IF NOT EXISTS bookings (
		id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
		cell text NOT NULL REFERENCES cells(name),
		kind text NOT NULL DEFAULT 'machine' CHECK (kind IN ('machine', 'budget')),
		size text NOT NULL,
		request text,
		return_url text,
		set_at timestamptz,
		created_at timestamptz NOT NULL DEFAULT now(),
		expires_at timestamptz NOT NULL,
		UNIQUE (cell, request)
	);
	CREATE TABLE IF NOT EXISTS booking_links (
		token_hash text PRIMARY KEY,
		booking uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
		email text NOT NULL,
		size text NOT NULL,
		budget numeric(10,2),
		expires_at timestamptz NOT NULL
	);
	CREATE TABLE IF NOT EXISTS machines (
		id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
		cell text NOT NULL REFERENCES cells(name),
		booking uuid NOT NULL UNIQUE REFERENCES bookings(id),
		number int NOT NULL,
		size text NOT NULL,
		price numeric(10,2) NOT NULL,
		state text NOT NULL CHECK (state IN ('unpaid', 'booked', 'starting', 'joining', 'joined', 'left', 'failed', 'ended')),
		problem text,
		tries int NOT NULL DEFAULT 0,
		looks int NOT NULL DEFAULT 0,
		join_script text,
		join_key text,
		join_until timestamptz,
		ordered_by text NOT NULL,
		ordered_at timestamptz NOT NULL DEFAULT now(),
		changed_at timestamptz NOT NULL DEFAULT now(),
		joined_at timestamptz,
		left_at timestamptz,
		UNIQUE (cell, number)
	);
`;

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
			.then(() => db!.unsafe(machinesSchema))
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
