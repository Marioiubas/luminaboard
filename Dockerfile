# ---- Stage 1: Build client bundle & verify TypeScript ----
FROM node:24-slim AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build && node scripts/build-server.mjs --warm

# ---- Stage 2: Minimal production runtime ----
FROM node:24-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV DATA_DIR=/data
ENV TRUST_PROXY=true
ENV NODE_COMPILE_CACHE=/app/server-dist/.cache

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir -p /data && chown -R node:node /data

COPY --from=builder /app/dist ./dist
COPY --from=builder --chown=node:node /app/server-dist ./server-dist
COPY --from=builder /app/server ./server
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/tsconfig.server.json ./tsconfig.server.json

USER node
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Run node directly (not via npm) so SIGTERM reaches the server: it saves rooms and
# uploads pending changes to the cloud database before the container stops.
# One file, already compiled: a container that was asleep answers sooner. The sources are there for `npm start`.
CMD ["node", "server-dist/index.mjs"]
