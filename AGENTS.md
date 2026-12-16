## Aufbau

Ein Repo, zwei Seiten, eine Marke (Bun-Workspaces):

- `apps/website` – eigen-platform.com, die Website für Firmen (Hero mit Panels).
- `apps/developers` – developer.eigen-platform.com, die Seite für Entwickler (scrollbar, immer dunkel).
- `apps/server` – kleiner Bun-Server im Image: liefert eine der beiden Seiten aus und für die Website
  die API unter `/api` (Warteliste mit Double-Opt-in, Kontaktformular per Mail). Läuft auch ohne
  Datenbank und Mail (API sagt dann 503, die Seite fällt zurück). Umgebung: `apps/server/src/config.ts`.
- `packages/brand` (`@eigen/brand`) – was beide teilen: Tokens (`tokens.css`), Icons (`Icon.astro`,
  `icons.ts`, `icons/`), Logo und Favicons. Nur Marke, kein Layout: was nur eine Seite braucht,
  bleibt in ihrer App (z. B. `apps/website/src/styles/layout.css`).

Jede App ist ein eigenes Astro-Projekt und wird für sich deployt. Auf Eigen: Repository-Link ohne
Ordner, gebaut wird das `Dockerfile` im Wurzelordner (beide Seiten, wegen `packages/brand`). Die
Einstellung `SITE` wählt, was ausgeliefert wird: `website` (Standard) oder `developers`. Links zwischen beiden laufen über
`PUBLIC_WEBSITE_URL` / `PUBLIC_DEVELOPERS_URL`; lokal setzt `.env.development` die Dev-Server.

## Development

`bun install` im Wurzelordner. Dev-Server im Ordner der App starten, im Hintergrund:

```
cd apps/website && astro dev --background      # http://localhost:4321
cd apps/developers && astro dev --background   # http://localhost:4320
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs` (im selben Ordner).
Bauen und prüfen für beide: `bun run build`, `bun run check`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Texte auf der Seite

- **Kein Trennpunkt (·, Mittelpunkt).** Nie, auch nicht zwischen Links, Angaben oder in Schildern. Stattdessen ganze Sätze, Komma oder eigene Zeile.
