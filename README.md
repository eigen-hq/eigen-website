# eigen-website

Marketing-Website von Eigen. Astro + Bun.

## Entwicklung

```bash
bun install
bun run dev      # http://localhost:4321
bun run build    # statischer Build nach dist/
bun run preview
```

## Struktur

- `src/pages/index.astro` – Home (Hero mit Figma-Texture-Effekt)
- `src/components/Header.astro` – Header, Caret schiebt ihn nach unten/oben
- `src/layouts/Base.astro` – HTML-Grundgerüst, Font (Plus Jakarta Sans)
- `src/assets/` – Bilder/SVGs aus Figma

Design: Figma-Datei „Entwurf“, Seite „Home“.
