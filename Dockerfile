# Baut beide Seiten des Monorepos (Bun-Workspace: apps/* brauchen packages/brand) und den Server
# (apps/server), der eine davon ausliefert. Welche, sagt SITE beim Start: website (Standard,
# eigen-platform.com, mit der API für Warteliste und Kontakt) oder developers
# (developer.eigen-platform.com). Auf Eigen: Deploy aus dem Repository-Root, die Entwickler-Seite
# mit der Einstellung SITE=developers. Was der Server aus der Umgebung liest: apps/server/src/config.ts.
# Gebaut wird auf der Architektur der Build-Maschine: heraus kommen nur statische Dateien und ein
# JavaScript-Bündel ohne native Module. Die letzte Stufe kopiert sie bloß (kein RUN) und läuft so
# auf amd64 wie auf arm64.
FROM --platform=$BUILDPLATFORM node:24-slim AS build
WORKDIR /src
RUN npm install -g bun@1.3.13
# Erst nur die Paketlisten: Abhängigkeiten bleiben im Cache, solange sie sich nicht ändern.
COPY package.json bun.lock ./
COPY apps/website/package.json apps/website/
COPY apps/developers/package.json apps/developers/
COPY packages/brand/package.json packages/brand/
COPY packages/words/package.json packages/words/
COPY apps/server/package.json apps/server/
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1.3.13-alpine
COPY --from=build /src/apps/server/dist/server.js /app/server.js
COPY --from=build /src/apps/website/dist /srv/website
COPY --from=build /src/apps/developers/dist /srv/developers
ENV SITE=website PORT=8080 NODE_ENV=production
USER bun
EXPOSE 8080
CMD ["bun", "/app/server.js"]
