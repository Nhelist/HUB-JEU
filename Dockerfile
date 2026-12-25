# Red Room : le site et le serveur de jeu dans une seule boîte, prête pour Coolify ou tout serveur Docker.

# 1. Construire le site
FROM node:22-slim AS construire
WORKDIR /jeu
COPY hub/package.json hub/package-lock.json hub/
RUN cd hub && npm ci --include=dev
COPY maquettes/arriere-salle maquettes/arriere-salle
COPY hub hub
RUN cd hub && npm run build && npm prune --omit=dev

# 2. Ne garder que ce qui sert à jouer
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /jeu/hub
COPY --from=construire /jeu/hub/package.json ./
COPY --from=construire /jeu/hub/node_modules/ws ./node_modules/ws
COPY --from=construire /jeu/hub/serveur ./serveur
COPY --from=construire /jeu/hub/src ./src
COPY --from=construire /jeu/hub/dist ./dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/enligne.json" || exit 1
CMD ["node", "--experimental-strip-types", "serveur/index.ts"]
