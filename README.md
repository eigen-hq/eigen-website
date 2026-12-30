# Die Websites von Eigen

[eigen-platform.com](https://eigen-platform.com) für Firmen und [developer.eigen-platform.com](https://developer.eigen-platform.com) für Entwickler, auf Deutsch und Englisch. Gebaut mit Astro und Bun.

Eigen selbst: [eigen-platform](https://github.com/eigen-hq/eigen-platform). Aufbau und Regeln hier: [AGENTS.md](AGENTS.md).

## Starten

```
bun install
bun run dev              # apps/website, http://localhost:4321
bun run dev:developers   # apps/developers, http://localhost:4320
```

## Betrieb

Das Image (`Dockerfile`) startet `apps/server`: Es liefert die Seite aus, die `SITE` nennt, und für
die Website die API unter `/api` (Warteliste, Kontaktformular). Umgebung mit Beispielen:
`.env.example`. Auf Eigen braucht die App `eigen-website` dafür `needs.database` (Postgres →
`DATABASE_URL`) und `needs.mail` (→ `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`,
`MAIL_FROM`). Ohne beides startet sie trotzdem; die Seiten laufen wie gehabt.

## Rechner dazubuchen

Zellen, die wir betreiben, buchen hier weitere Rechner (`apps/server/src/cells.ts` und `booking.ts`,
Buchungsseite `/buchen`): ein Mensch einzeln, oder die Zelle selbst bis zu einem Budget, das er
einmal festlegt. Größen und Preise stehen nur in `apps/website/src/data/machines.ts`, bezahlt wird
über `apps/server/src/payments.ts`. Gestartet werden die Rechner vom Programm `provision` in
eigen-hosting; beide teilen den Schlüssel `HOSTING_ACCESS` (geheime Einstellung der App). Zum
Ausprobieren ohne Rechnung: `PAYMENT=test`, nie auf der echten Seite, dort könnte sonst jeder ohne
Geld „bezahlen“. Test gegen eine leere Datenbank:

```
cd apps/server && TEST_DATABASE_URL=postgres://… bun test
```

## Releases der Plattform und Stand der Zellen

Jede Zelle holt sich neue Releases selbst, unsere eigene Produktion zuerst
(`apps/server/src/fleet.ts`). Hier melden sich alle Zellen stündlich, und hier steht, ob ein Release
schon zu den Kunden darf: `GET /api/releases/<version>` sagt `wait`, `go` oder `stop`, ein Workflow in
eigen-platform fragt danach und schaltet das Release auf GitHub frei oder nimmt es zurück. Frei ist
es nach einem Tag ohne Störung auf der eigenen Produktion, und es hält an, wenn eine Zelle davon
zurückgeht. Solange es keine eigene Produktion gibt, ist es gleich frei: Ohne bestandenen Update-Test
kommt kein Release heraus. Mail an uns kommt bei jedem Rückfall, wenn eine Zelle drei Stunden nichts sagt, wenn sie
wieder da ist und wenn sie zurückbleibt. Ansehen und von Hand entscheiden: `provision cells` und
`provision release` in eigen-hosting.
