/**
 * Wie es den Zellen geht, die wir betreiben, und welches Release sie bekommen (eigen-platform, E-750).
 *
 * Jede Zelle holt sich Releases selbst. Unsere eigene Produktion (early) nimmt ein Release sofort,
 * alle anderen erst, wenn es auf GitHub das neueste ist. Das wird es hier: Jede Stunde fragt ein
 * Workflow in eigen-platform nach dem Urteil und schaltet das Release danach frei oder nimmt es zurück.
 *   GET  /api/releases/<version>          öffentlich, ohne Angaben zu Kunden → { version, verdict: wait | go | stop, why };
 *                                         ?urgent=1: eine Sicherheitslücke, die eigene Produktion probiert kürzer
 *   POST /api/cell/result                 die Zelle sagt, was auf ihr läuft: beim Installieren jeder Schritt,
 *                                         danach stündlich und nach jedem Update (docs/installation.md, „The result“)
 *   GET  /api/hosting/fleet               alle Zellen und Releases auf einen Blick
 *   PUT  /api/hosting/releases/<version>  { verdict: go | stop | auto, why? } ein Mensch entscheidet, auto nimmt es zurück
 *
 * Die Regel: Läuft ein Release auf der eigenen Produktion einen Tag lang ohne Störung, bekommen es
 * die Kunden. Geht eine Zelle davon zurück, hält es an; sind schon viele Zellen darauf, erst ab
 * jeder zwanzigsten. Gibt es keine eigene Produktion, ist es gleich frei: Der Update-Test, ohne den
 * kein Release herauskommt, ist dann die ganze Probe. Post an uns kommt bei jedem Rückfall, wenn eine
 * Zelle verstummt oder zurückbleibt und wenn ein Release hängen bleibt.
 */
import { databaseReady } from './config';
import { database } from './db';
import { body, json, limited } from './http';
import { tellUs } from './mail';

const hour = 3600_000;
/** So lange läuft ein Release ohne Störung auf der eigenen Produktion, bevor Kunden es bekommen. */
const trial = { usual: 24 * hour, urgent: 2 * hour };
/** Die Zelle meldet sich stündlich. Älter als das zählt „gesund“ nicht mehr, und wir sehen nach. */
const freshFor = 3 * hour;
/** Die Zelle verteilt sich über drei Nächte und wartet höchstens sieben Tage, danach stimmt etwas nicht. */
const lateAfter = 10 * 24 * hour;
const stuckAfter = 4 * 24 * hour;

type Row = Record<string, any>;
export const isVersion = (v: unknown): v is string => typeof v === 'string' && /^v\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v);
/** a ist neuer als b. */
export const newer = (a: string, b: string) => {
	const [x, y] = [a, b].map((v) => v.slice(1).split('.').map(Number)) as [number[], number[]];
	const at = x.findIndex((n, i) => n !== y[i]);
	return at >= 0 && x[at]! > y[at]!;
};
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const time = (v: unknown) => (v ? new Date(v as string).getTime() : 0);

// ---------- Was eine Zelle meldet ----------

export async function report(cell: Row, data: Record<string, unknown> | null): Promise<Response> {
	const state = text(data?.state, 20);
	if (!data || !state) return json(400, { error: 'state' });
	const sql = await database();
	// Aus einem Klon installiert: Die Version ist ein Commit. Sie steht dann da, zählt aber für kein Release.
	const release = text(data.release, 60);
	const failed = data.error as Row | undefined;
	const problem = state === 'failed' ? [text(failed?.step, 200), text(failed?.message, 1000)].filter(Boolean).join(': ') || 'Ohne Angabe.' : null;
	// Nur die laufende Zelle sagt, ob sie gesund ist. Der Installer sagt am Ende nur, dass sie bereit ist.
	const healthy = typeof data.healthy === 'boolean' ? data.healthy : null;
	const well = state === 'ready' && healthy === true;
	await sql`
		UPDATE cells SET
			state = ${state}, release = coalesce(${release}, release), problem = ${problem}, held = ${data.held === true},
			healthy = coalesce(${healthy}, healthy), heard_at = now(), silent_told = false,
			release_since = CASE WHEN ${release}::text IS NULL OR release = ${release} THEN release_since ELSE now() END,
			well_since = CASE WHEN NOT ${well} THEN NULL WHEN release = ${release} THEN coalesce(well_since, now()) ELSE now() END
		WHERE name = ${cell.name}`;
	if (isVersion(release)) await sql`INSERT INTO releases (version) VALUES (${release}) ON CONFLICT DO NOTHING`;
	if (problem && cell.state !== 'failed') await tellOf(cell,`Installation von ${cell.name} hängt`, `Die Zelle ${cell.name} (${cell.company}) ist bei der Installation stehen geblieben.\n\n${problem}`);

	// Ohne Grenze: Das gibt es nur einmal je Stille, die wir gesagt haben.
	if (cell.silent_told) await tellUs(`${cell.name} meldet sich wieder`, `Die Zelle ${cell.name} (${cell.company}) ist wieder da. Still war sie seit ${new Date(cell.heard_at).toISOString()}. Es ist nichts zu tun.`);

	const back = data.wentBack as Row | undefined;
	if (isVersion(back?.release) && (await wasOurs(cell, back.release))) {
		const error = text(back.error, 1000);
		const fresh = await sql`
			WITH known AS (INSERT INTO releases (version) VALUES (${back.release}) ON CONFLICT DO NOTHING)
			INSERT INTO release_failures (version, cell, error) VALUES (${back.release}, ${cell.name}, ${error}) ON CONFLICT DO NOTHING RETURNING cell`;
		if (fresh.length) {
			const now = await verdictOf(back.release, false);
			const what = now.verdict === 'stop' ? 'Es hält damit überall an: Keine weitere Zelle bekommt es.' : 'Die anderen Zellen bekommen es weiter.';
			await tellOf(
				cell,
				`${back.release} ging auf ${cell.name} zurück`,
				`Die Zelle ${cell.name} (${cell.company}) hat das Update auf ${back.release} nicht geschafft. ${release ? `Sie läuft mit ${release} weiter.` : ''}\n\n${error ?? 'Ohne Angabe.'}\n\n${what}\n\nAnders entscheiden: provision release ${back.release} go | stop | auto`,
			);
		}
	}
	return json(200, { ok: true });
}

/** Kunden bekommen ein Release nach der eigenen Produktion. Was dort noch nicht lief, hält eine Zelle auch nicht auf. */
async function wasOurs(cell: Row, version: string) {
	const sql = await database();
	const own = await sql`SELECT release FROM cells WHERE early AND ended_at IS NULL`;
	return cell.early || !own.length || own.some((c: Row) => isVersion(c.release) && !newer(version, c.release));
}

/** Post an uns über das, was eine Zelle meldet: höchstens zehnmal am Tag, sonst füllt eine allein das Postfach. */
async function tellOf(cell: Row, subject: string, text: string) {
	if (limited(`told:${cell.name}`, 10, 24 * hour)) return console.error('not mailed', subject);
	await tellUs(subject, text);
}

// ---------- Wer es bekommt ----------

export type Verdict = { version: string; verdict: 'wait' | 'go' | 'stop'; why: string };

/** Das Urteil über ein Release. why steht im Protokoll des Workflows, öffentlich und auf Englisch: keine Namen. */
export async function verdictOf(version: string, urgent: boolean): Promise<Verdict> {
	const sql = await database();
	const say = (verdict: Verdict['verdict'], why: string) => ({ version, verdict, why });
	const [known] = await sql`SELECT * FROM releases WHERE version = ${version}`;
	if (known?.verdict) return say(known.verdict, `decided by hand${known.why ? `: ${known.why}` : ''}`);

	const [count] = await sql`
		SELECT (SELECT count(*)::int FROM release_failures WHERE version = ${version}) AS failed,
			(SELECT count(*)::int FROM release_failures f JOIN cells c ON c.name = f.cell WHERE f.version = ${version} AND c.early) AS early,
			(SELECT count(*)::int FROM cells WHERE release = ${version} AND ended_at IS NULL) AS runs`;
	if (count.early) return say('stop', 'it went back on our own production');
	if (count.failed && count.failed * 20 > count.failed + count.runs) return say('stop', `it went back on ${count.failed} of ${count.failed + count.runs} cells`);
	// Einmal freigegeben bleibt es dabei: Eine Störung der Produktion am Tag danach nimmt den Kunden nichts weg.
	if (known?.passed_at) return say('go', 'it ran well on our own production');

	const own = await sql`SELECT * FROM cells WHERE early AND ended_at IS NULL`;
	if (!own.length) return say('go', 'it passed its update test, and we have no production of our own to try it on first');
	const early = own.filter((c: Row) => c.release === version);
	if (!early.length) return say('wait', 'our own production does not run it yet');
	const need = urgent ? trial.urgent : trial.usual;
	const hours = (ms: number) => Math.floor(ms / hour);
	for (const cell of early as Row[]) {
		if (Date.now() - time(cell.heard_at) > freshFor) return say('wait', 'our own production has not reported for hours');
		if (!cell.well_since) return say('wait', 'our own production runs it and is not healthy');
		const ran = Date.now() - time(cell.well_since);
		if (ran < need) return say('wait', `it runs well on our own production for ${hours(ran)} of ${hours(need)} hours`);
	}
	// Festgehalten wird nur die ganze Probe: Ob es eilt, sagt, wer fragt, und fragen kann jeder.
	if (!urgent) await sql`UPDATE releases SET passed_at = now() WHERE version = ${version} AND passed_at IS NULL`;
	return say('go', 'it ran well on our own production');
}

export async function releaseApi(url: URL): Promise<Response> {
	const version = url.pathname.split('/')[3];
	if (!isVersion(version)) return json(404, { error: 'not found' });
	if (!databaseReady()) return json(503, { error: 'unavailable' });
	return json(200, await verdictOf(version, url.searchParams.get('urgent') === '1'));
}

// ---------- Für uns ----------

export async function fleet(): Promise<Response> {
	const sql = await database();
	const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
	const cells = await sql`SELECT * FROM cells WHERE ended_at IS NULL ORDER BY early DESC, name`;
	const rows = await sql`SELECT * FROM releases`;
	const failures = await sql`SELECT * FROM release_failures ORDER BY at DESC`;
	const versions = rows.sort((a: Row, b: Row) => (newer(a.version, b.version) ? -1 : 1)).slice(0, 10);
	return json(200, {
		cells: cells.map((c: Row) => ({
			name: c.name, company: c.company, early: c.early, release: c.release, since: iso(c.release_since), state: c.state,
			healthy: c.healthy, held: c.held, heardAt: iso(c.heard_at), silent: !!c.heard_at && Date.now() - time(c.heard_at) > freshFor, problem: c.problem,
		})),
		releases: await Promise.all(versions.map(async (r: Row) => ({
			...(await verdictOf(r.version, false)), firstSeen: iso(r.first_seen_at),
			cells: cells.filter((c: Row) => c.release === r.version).length,
			wentBack: failures.filter((f: Row) => f.version === r.version).map((f: Row) => ({ cell: f.cell, error: f.error, at: iso(f.at) })),
		}))),
	});
}

export async function decide(req: Request, version: string | undefined): Promise<Response> {
	const data = await body(req, 5_000);
	const verdict = data?.verdict;
	if (!isVersion(version)) return json(400, { error: 'version' });
	if (verdict !== 'go' && verdict !== 'stop' && verdict !== 'auto') return json(400, { error: 'verdict' });
	const sql = await database();
	const [set, why] = verdict === 'auto' ? [null, null] : [verdict, text(data?.why, 200)];
	await sql`
		INSERT INTO releases (version, verdict, why, decided_at) VALUES (${version}, ${set}, ${why}, now())
		ON CONFLICT (version) DO UPDATE SET verdict = EXCLUDED.verdict, why = EXCLUDED.why, decided_at = now()`;
	return json(200, await verdictOf(version, false));
}

/** Stündlich: verstummte Zellen, Zellen, die zurückbleiben, und Releases, die hängen bleiben. Je Fall eine Mail. */
export async function watchFleet(up = process.uptime() * 1000) {
	if (!databaseReady()) return;
	const sql = await database();
	const ago = (ms: number) => new Date(Date.now() - ms);
	// Gemerkt wird erst, was rausging: Fällt gerade auch die Post aus, sagt es die nächste Stunde.
	// Und waren wir selbst weg, konnte keine Zelle etwas sagen: Erst hat jede ihre Stunde.
	const silent = up < 1.5 * hour ? [] : await sql`SELECT * FROM cells WHERE ended_at IS NULL AND NOT silent_told AND heard_at < ${ago(freshFor)}`;
	for (const c of silent as Row[]) {
		if (await tellUs(`${c.name} meldet sich nicht`, `Die Zelle ${c.name} (${c.company}) hat sich zuletzt am ${new Date(c.heard_at).toISOString()} gemeldet, sonst tut sie es stündlich. Läuft der Server?\n\nSobald sie sich wieder meldet, kommt noch eine Mail.`))
			await sql`UPDATE cells SET silent_told = true WHERE name = ${c.name} AND heard_at < ${ago(freshFor)}`;
	}

	const passed = await sql`SELECT version FROM releases WHERE coalesce(CASE WHEN verdict = 'go' THEN decided_at END, passed_at) < ${ago(lateAfter)} AND verdict IS DISTINCT FROM 'stop'`;
	const due = (passed as Row[]).map((r) => r.version as string).reduce((best, v) => (!best || newer(v, best) ? v : best), '');
	if (due && (await verdictOf(due, false)).verdict === 'go') {
		const cells = await sql`SELECT * FROM cells WHERE ended_at IS NULL AND NOT held AND NOT silent_told AND late_told IS DISTINCT FROM ${due} AND NOT EXISTS (SELECT 1 FROM release_failures f WHERE f.cell = cells.name AND f.version = ${due})`;
		for (const c of (cells as Row[]).filter((c) => isVersion(c.release) && newer(due, c.release))) {
			if (await tellUs(`${c.name} bleibt auf ${c.release}`, `${due} ist seit über zehn Tagen für alle da, die Zelle ${c.name} (${c.company}) läuft noch mit ${c.release} und hat nicht gesagt, dass sie es so will.`))
				await sql`UPDATE cells SET late_told = ${due} WHERE name = ${c.name}`;
		}
	}

	const waiting = await sql`SELECT version FROM releases WHERE NOT wait_told AND verdict IS NULL AND passed_at IS NULL AND first_seen_at < ${ago(stuckAfter)}`;
	const [own] = await sql`SELECT release FROM cells WHERE early AND ended_at IS NULL LIMIT 1`;
	for (const { version } of waiting as Row[]) {
		const now = await verdictOf(version, false);
		// Nur das Release, auf dem die eigene Produktion steht: Ein überholtes braucht niemand mehr.
		if (now.verdict !== 'wait' || own?.release !== version || await tellUs(`${version} kommt nicht bei den Kunden an`, `Das Release läuft seit Tagen auf der eigenen Produktion und ist nicht frei: ${now.why}.\n\nVon Hand freigeben: provision release ${version} go`))
			await sql`UPDATE releases SET wait_told = true WHERE version = ${version}`;
	}
}
