ARG ALPINE_VERSION=3.24
FROM oven/bun:1.3.14 AS bun
FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
COPY package.json bun.lock ./
COPY tools/patches ./tools/patches
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

FROM base AS dependencies
# The API imports simple-icons via ESM. SQLite loads one native binary on Alpine.
RUN bun install --production --frozen-lockfile --ignore-scripts --filter @subly/backend \
    && cd node_modules \
    && rm -rf better-sqlite3/deps better-sqlite3/src simple-icons/icons simple-icons/index.js zod/src \
    && find better-sqlite3/prebuilds -type f ! -name "linuxmusl-$(node -p process.arch).node" -delete \
    && find . -type f \( -name '*.map' -o -name '*.d.*ts' -o -path '*/test/*' -o -path '*/docs/*' \) -delete

FROM base AS frontend-build
RUN bun install --frozen-lockfile --ignore-scripts --filter @subly/frontend
COPY tools/tsconfig.base.json ./tools/
COPY frontend ./frontend
ARG VITE_API_ORIGIN=""
RUN bun run build:frontend

FROM scratch AS web
COPY --from=frontend-build /app/frontend/dist/ /

FROM base AS build
RUN bun install --frozen-lockfile --ignore-scripts
COPY tools ./tools
COPY frontend ./frontend
COPY backend ./backend
RUN bun run lint && bun run format:check && bun run test && bun run build

FROM node:24-alpine${ALPINE_VERSION} AS runtime
FROM alpine:${ALPINE_VERSION} AS api
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/app/data API_ONLY=true
LABEL org.opencontainers.image.licenses="MIT"
RUN apk add --no-cache libstdc++ libatomic \
    && addgroup -g 1000 node && adduser -D -u 1000 -G node node \
    && mkdir /app/data && chown node:node /app/data
COPY --from=runtime /usr/local/bin/node /usr/local/bin/node
COPY LICENSE ./
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/backend ./backend
COPY backend/src ./backend/src
USER node
RUN node -e "new (require('better-sqlite3'))(':memory:').close()"
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4319)+'/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","backend/src/index.ts"]

FROM api AS combined
ENV API_ONLY=false
COPY --from=build /app/frontend/dist ./frontend/dist
