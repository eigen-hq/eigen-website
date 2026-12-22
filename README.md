Websites von Eigen – Astro + Bun, ein Repo mit zwei Seiten und gemeinsamer Marke (Aufbau: `AGENTS.md`).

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
