/**
 * Datenbank der Website (needs.database, Postgres über Bun.sql). Die Warteliste: Adresse,
 * Plan, Bestätigung. new_plan: Plan, den eine schon bestätigte Adresse neu gewählt hat; gilt erst,
 * wenn sie den Link der Mail anklickt (api.ts). Kontaktanfragen werden nicht gespeichert, sie gehen nur per Mail raus.
 * waitlist_events: Verlauf ohne Personendaten (eingetragen, bestätigt, ausgetragen, unbestätigt
 * gelöscht; mit Plan), damit die Entwicklung der Warteliste sichtbar bleibt, auch wenn Einträge gelöscht werden.
 * Dazu die gebuchten Rechner (machinesSchema unten), der Stand der Zellen (fleetSchema) und ihre Ports (portsSchema).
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
	-- Sprache, in der jemand bestellt hat: Daran halten sich die Mails.
	ALTER TABLE cells ADD COLUMN IF NOT EXISTS budget_lang text NOT NULL DEFAULT 'de';
	ALTER TABLE machines ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'de';
`;

/**
 * Wie es den Zellen geht und welches Release sie bekommen (fleet.ts). early: unsere eigene Produktion.
 * well_since: seit wann sie mit diesem Release ohne Störung läuft. *_told: Darüber ging schon Post an uns.
 * releases: passed_at hat die eigene Produktion bestanden, verdict steht nur, wenn ein Mensch entschieden hat.
 */
const fleetSchema = `
	ALTER TABLE cells
		ADD COLUMN IF NOT EXISTS early boolean NOT NULL DEFAULT false,
		ADD COLUMN IF NOT EXISTS state text,
		ADD COLUMN IF NOT EXISTS problem text,
		ADD COLUMN IF NOT EXISTS release text,
		ADD COLUMN IF NOT EXISTS release_since timestamptz,
		ADD COLUMN IF NOT EXISTS healthy boolean,
		ADD COLUMN IF NOT EXISTS well_since timestamptz,
		ADD COLUMN IF NOT EXISTS held boolean NOT NULL DEFAULT false,
		ADD COLUMN IF NOT EXISTS heard_at timestamptz,
		ADD COLUMN IF NOT EXISTS silent_told boolean NOT NULL DEFAULT false,
		ADD COLUMN IF NOT EXISTS late_told text;
	CREATE TABLE IF NOT EXISTS releases (
		version text PRIMARY KEY,
		first_seen_at timestamptz NOT NULL DEFAULT now(),
		passed_at timestamptz,
		verdict text CHECK (verdict IN ('go', 'stop')),
		why text,
		decided_at timestamptz,
		wait_told boolean NOT NULL DEFAULT false
	);
	CREATE TABLE IF NOT EXISTS release_failures (
		version text NOT NULL REFERENCES releases(version) DEFERRABLE INITIALLY DEFERRED,
		cell text NOT NULL REFERENCES cells(name),
		error text,
		at timestamptz NOT NULL DEFAULT now(),
		PRIMARY KEY (version, cell)
	);
`;

/**
 * Ports, die Apps einer Zelle nach außen öffnen (cells.ts). ports: was die Zelle zuletzt gemeldet hat.
 * ports_done: bis zu welcher Meldung provision die Firewall des Anbieters nachgezogen hat, ports_open: was
 * davon offen ist. ports_problem: warum es zuletzt nicht ging.
 */
const portsSchema = `
	ALTER TABLE cells
		ADD COLUMN IF NOT EXISTS ports text[] NOT NULL DEFAULT '{}',
		ADD COLUMN IF NOT EXISTS ports_done text[] NOT NULL DEFAULT '{}',
		ADD COLUMN IF NOT EXISTS ports_open text[] NOT NULL DEFAULT '{}',
		ADD COLUMN IF NOT EXISTS ports_problem text,
		ADD COLUMN IF NOT EXISTS ports_at timestamptz;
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
			.then(() => db!`ALTER TABLE waitlist ADD COLUMN IF NOT EXISTS new_plan text, ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'de'`)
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
			.then(() => db!.unsafe(fleetSchema))
			.then(() => db!.unsafe(portsSchema))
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
