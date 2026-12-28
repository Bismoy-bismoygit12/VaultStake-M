# VaultStake image for self-hosting (VPS). Railway does not use this file:
# it lives outside the repo root on purpose, so Railway keeps its own build.
# Build from the repo root:  docker build -f deploy/vps/Dockerfile .

FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --include=dev
COPY web/ ./
RUN npm run build

FROM node:22-alpine AS server-deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production PORT=5181
WORKDIR /app
COPY --from=server-deps /app/server/node_modules ./server/node_modules
COPY server/ ./server/
COPY --from=web /app/web/dist ./web/dist
RUN chown -R node:node /app
USER node
WORKDIR /app/server
EXPOSE 5181
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/" >/dev/null || exit 1
# Update the database, then start the server (same as Railway's npm start)
CMD ["sh", "-c", "npm run migrate && exec npm start"]
