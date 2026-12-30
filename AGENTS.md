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
- `packages/words` (`@eigen/words`) – macht aus den deutschen Quellen die englischen Seiten (siehe
  „Deutsch und Englisch“).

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

## Deutsch und Englisch

Alles, was jemand liest, gibt es in beiden Sprachen. Die Seiten stehen nur auf Deutsch in den Quellen,
Englisch liegt unter `/en`: Beim Bauen ersetzt `packages/words` jeden Text durch den aus
`apps/<app>/en/<Pfad der Quelle>.txt` (deutsche Zeile, darunter eingerückt die englische).

- **Text geändert oder neu:** `bun run words` trägt ihn mit `?` ein, das `?` durch das Englische ersetzen
  (`-` lässt den Text weg). `bun run check` scheitert, solange etwas fehlt. Was in mehreren Dateien
  steht, gehört nach `en/common.txt`, was in beiden Sprachen gleich ist, nach `en/same.txt`.
- **Neue Seite oder neuer Anker:** englische Adresse in `packages/words/src/paths.ts`, die Seite dazu in
  `words({ … })` in der `astro.config.mjs` der App. Links in den Quellen bleiben deutsch.
- **Mails und Seiten des Servers:** beide Sprachen stehen nebeneinander, `say('Deutsch', 'English')`
  (`apps/server/src/language.ts`). Mails an uns selbst bleiben deutsch.
- **Ansehen:** `EIGEN_LANG=en astro dev`, dann `/en`.
- Englisch wird geschrieben, nicht übersetzt: amerikanisch, „you“, Wörter bekannter Produkte. Rechtliches
  auf Englisch ist eine Übersetzung, verbindlich ist das Deutsche.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Gestaltung

- **Vom Besten ausgehen.** Vor der ersten Zeile zwei oder drei Seiten nennen, die genau diese Aufgabe am besten lösen (Stripe
  und Linear für eine Startseite, Vercel und Stripe für Entwickler), ansehen, was sie zuerst zeigen und was sie weglassen. Dann
  dazugeben, was nur wir haben: Die KI macht die Arbeit, der Mensch schaut zu und steuert.
- **Die eigene Arbeit ansehen.** Bilder machen (1440 und 390 breit, Deutsch und `/en`), die drei schwächsten Stellen benennen,
  verbessern, noch einmal ansehen. Schluss, wenn nur noch Geschmack übrig ist, meist nach zwei oder drei Runden.
- **Fragen an jedes Bild:** Was sieht man zuerst, und ist es das, wofür jemand kommt? Was würde niemand vermissen? Wo sitzt ein
  Abstand, eine Kante oder ein Umbruch schief?
- **Nie eine Textwand.** In Sekunden ist klar, worum es geht und was man tun kann. Die Sache zeigen statt beschreiben, Einzelheiten
  erst auf Klick oder auf einer eigenen Seite. Wer von Text erschlagen wird, ist weg.
- **Vorher und nachher** gehören in den Pull Request.

Die Regeln sind ein guter Anfang, keine Grenze. Eine bessere Idee geht vor.

## Texte auf der Seite

- **Kein Trennpunkt (·, Mittelpunkt).** Nie, auch nicht zwischen Links, Angaben oder in Schildern. Stattdessen ganze Sätze, Komma oder eigene Zeile.
