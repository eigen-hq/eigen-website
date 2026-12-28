/**
 * Server im Image (Dockerfile): liefert eine der beiden Seiten aus (SITE=website oder
 * developers, Ordner /srv/<SITE>) und, nur für die Website, die API unter /api (api.ts).
 * Startet immer, auch ohne Datenbank und Mail (config.ts).
 */
import { api } from './api';
import { booking } from './booking';
import { config, databaseReady, mailReady } from './config';
import { pruneUnconfirmed } from './db';
import { pruneBookings } from './cells';
import { watchFleet } from './fleet';
import { inLanguage, languageOf } from './language';
import { broken } from './page';
import { staticFiles } from './static';

// Das Image enthält beide Seiten: Die Developer-Seite schickt Pfade der Website dorthin (static.ts).
const serve = staticFiles(`${config.root}/${config.site}`, config.site === 'developers' ? { root: `${config.root}/website`, url: config.publicUrl } : undefined);
const withApi = config.site === 'website';

/** Adresse des Besuchers: hinter dem Ingress der Zelle steht sie in X-Real-IP / X-Forwarded-For. */
function clientIp(req: Request, server: Bun.Server<undefined>) {
	return (
		req.headers.get('X-Real-IP') ||
		req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
		server.requestIP(req)?.address ||
		'unknown'
	);
}

const server = Bun.serve({
	port: config.port,
	// Die größte Eingabe sind die Ports einer Zelle (cells.ts). Mehr liest der Server gar nicht erst ein.
	maxRequestBodySize: 200_000,
	fetch(req, server) {
		const url = new URL(req.url);
		return inLanguage(/^\/en(\/|$)/.test(url.pathname) ? 'en' : languageOf(req), () => answer(req, url, server).catch(failed));
	},
	error: failed,
});

async function answer(req: Request, url: URL, server: Bun.Server<undefined>): Promise<Response> {
	if (withApi && (url.pathname === '/api' || url.pathname.startsWith('/api/'))) return api(req, url, clientIp(req, server));
	if (withApi && (url.pathname === '/buchen' || url.pathname.startsWith('/buchen/'))) return booking(req, url, clientIp(req, server));
	if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Methode nicht erlaubt', { status: 405, headers: { Allow: 'GET, HEAD' } });
	return serve(req, url.pathname);
}

function failed(error: Error) {
	console.error(error);
	return broken();
}

console.log(
	`${config.site} auf :${server.port}` +
		(withApi ? `, API: Datenbank ${databaseReady() ? 'an' : 'aus'}, Mail ${mailReady() ? 'an' : 'aus'}` : ''),
);

if (withApi && databaseReady()) {
	const prune = () => Promise.all([pruneUnconfirmed(), pruneBookings(), watchFleet()]).catch((error) => console.error('hourly work failed', error));
	prune();
	// Stündlich, damit „nach sieben Tagen gelöscht“ (Datenschutz, Mail) auf die Stunde stimmt.
	setInterval(prune, 3600_000).unref();
}
