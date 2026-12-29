FROM node:24-alpine AS construction
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN npm run build && npm prune --omit=dev --no-audit --no-fund -w @devis/api

FROM node:24-alpine
ENV NODE_ENV=production DOSSIER_PUBLIC=/app/apps/web/dist PORT=3000 NODE_OPTIONS=--max-old-space-size=160
WORKDIR /app
COPY --from=construction /app/node_modules node_modules
COPY --from=construction /app/package.json ./
COPY --from=construction /app/apps/api/package.json apps/api/
COPY --from=construction /app/apps/api/migrations apps/api/migrations
COPY --from=construction /app/apps/api/polices apps/api/polices
COPY --from=construction /app/apps/api/dist apps/api/dist
COPY --from=construction /app/apps/web/dist apps/web/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=4s --start-period=20s --retries=5 CMD wget -qO- http://127.0.0.1:3000/api/sante || exit 1
CMD ["node", "apps/api/dist/index.js"]
