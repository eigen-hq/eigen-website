import type { APIRoute } from 'astro';
import { homePath } from '../../../website/src/data/lang';
import { docs } from '../lib/links';

/**
 * llms.txt (llmstxt.org): kurze Zusammenfassung der Seite in Markdown für KI-Assistenten und
 * Antwortmaschinen. Was die Seite zeigt, dazu die Einzelheiten aus den Docs der Plattform, die
 * auf der Seite nur als kurze Liste oder gar nicht stehen.
 */
const repo = 'https://github.com/eigen-hq/eigen-platform';

export const GET: APIRoute = ({ site }) => {
	const url = (path: string) => new URL(homePath + path.slice(1), site).href;
	const body = `# Eigen für Entwickler

> Eigen ist eine Plattform für die eigenen Apps einer Firma. Eine Datei im Repository der App (cell.yaml) beschreibt, was die App braucht: Login, Rollen, Mail, KI-Modelle, Datenbank, Speicher. Eigen richtet das beim Deploy ein, sichert es, hält es aktuell und überwacht es, gehostet in Deutschland oder auf dem eigenen Server. Plattform und Office sind Open Source unter AGPL.

## Seite

- [Überblick](${url('/')}): Von der Demo zum Launch mit einer Datei.
- [Dienste](${url('/#dienste')}): Login mit OIDC und SCIM, Rollen aus Gruppen, Domains mit HTTPS, Netzregeln, Secrets, KI-Gateway (kompatibel zu OpenAI und Anthropic, bis zu acht Modelle je App mit eigenem Schlüssel und Budget), Mail, Postfächer, Calls über TURN oder LiveKit, Sprache, Postgres, MariaDB, MySQL, Volumes, S3-Bucket, Cache, Malware-Scan, Wissen der Firma.
- [Manifest](${repo}/blob/main/docs/app-manifest.md): cell.yaml liegt neben dem Code. Unter needs stehen Dienste, unter access Subdomain, Port, Login-Art und Gruppen. Platzhalter wie {{ .database.host }} füllt Eigen bei der Installation. Ohne Manifest erkennt Eigen Compose-Datei, Dockerfile oder Sprache selbst.
- [Deploy](${url('/#deploy')}): Quelle ist ein Git-Repository (auch privat), ein Image, eine Compose-Datei, ein Helm-Chart, ein Archiv oder das Manifest. Deploy über Konsole, REST-API oder per Assistent über MCP. Persönliche Apps laufen ohne Freigabe 14 Tage in einer Sandbox.
- [Workspace](${url('/#workspace')}): Apps stehen neben Mail, Dateien, Folien und Dokumenten, mit derselben Anmeldung und denselben Gruppen. Ein MCP-Endpunkt bündelt die Werkzeuge aller Apps für Claude, ChatGPT, Codex und andere Assistenten. Ereignisse als signierte Webhooks, REST-API in OpenAPI.
- [Betrieb](${url('/#betrieb')}): Updates mit Backup, Gesundheitscheck und automatischem Rollback. Backups verschlüsselt nach S3, SFTP, WebDAV oder SMB. Paketprüfung, Änderungen mit Freigabe, Logs und Metriken, Alarm an Mail, Slack, Teams, ntfy und PagerDuty, zweite Kopie, Builds in gVisor, mehrere Maschinen über WireGuard.
- [Katalog](${url('/#katalog')}): Offener Katalog im Repository der Plattform, ein Ordner mit Manifest je App. Nach einem angenommenen Pull Request ist die App in jeder Zelle mit einem Klick installierbar. Apps im Katalog werden nicht verkauft, jede Firma installiert sie kostenlos.

## Betrieb und Installation

- Für Entwickler kostenlos, gehostet wie auf dem eigenen Server. Zum Start reicht ein Repository mit Dockerfile, Compose-Datei oder erkennbarer Sprache, jeder Dienst kommt später als eine Zeile im Manifest dazu.
- Gehostet bei Eigen: eine Zelle im Rechenzentrum in Deutschland (Early Access).
- Eigener Server: Ubuntu 26.04 oder 24.04, 4 Kerne, 16 GB RAM, 80 GB Speicher und eine Domain. Installation mit \`curl -fsSL https://get.eigen-platform.com | bash\`, ein Befehl richtet die ganze Zelle ein. Kein eigenes Kubernetes nötig.
- Lizenz: Plattform und Office unter AGPL. Eigene Apps, Manifeste und Agenten fallen nicht darunter.

## Links

- [Quellcode auf GitHub](${repo})
- [Dokumentation](${docs}llms.txt)
- [Eigen für Firmen](https://eigen-platform.com/)
`;
	return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
