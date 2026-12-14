# Baut beide Seiten des Monorepos (Bun-Workspace: apps/* brauchen packages/brand) und liefert eine
# davon statisch aus. Welche, sagt SITE beim Start: website (Standard, eigen-platform.com) oder
# developers (developers.eigen-platform.com). Auf Eigen: Deploy aus dem Repository-Root, die
# Entwickler-Seite mit der Einstellung SITE=developers.
FROM node:24-slim AS build
WORKDIR /src
RUN npm install -g bun@1.3.13
# Erst nur die Paketlisten: Abhängigkeiten bleiben im Cache, solange sie sich nicht ändern.
COPY package.json bun.lock ./
COPY apps/website/package.json apps/website/
COPY apps/developers/package.json apps/developers/
COPY packages/brand/package.json packages/brand/
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/website/dist /srv/website
COPY --from=build /src/apps/developers/dist /srv/developers
ENV SITE=website
EXPOSE 8080
