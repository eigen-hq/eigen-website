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
