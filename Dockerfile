# Red Room : le site et le serveur de jeu dans une seule boîte, prête à héberger.
FROM node:22-slim AS construire
WORKDIR /jeu
COPY maquettes/arriere-salle maquettes/arriere-salle
COPY hub hub
RUN cd hub && npm ci --include=dev && npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production PORT=8080
WORKDIR /jeu/hub
COPY --from=construire /jeu/hub/package.json ./
COPY --from=construire /jeu/hub/node_modules ./node_modules
COPY --from=construire /jeu/hub/dist ./dist
COPY --from=construire /jeu/hub/serveur ./serveur
COPY --from=construire /jeu/hub/src ./src
USER node
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "serveur/index.ts"]
