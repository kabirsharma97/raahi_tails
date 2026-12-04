# syntax=docker/dockerfile:1
# Three targets built from one file:
#   runner  – the web app (default; small, non-root)
#   migrate – one-shot tools: prisma migrate deploy and the owner seed
# Build on the same OS family you run on: the database client engine is chosen at build time.
ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM deps AS migrate
COPY prisma ./prisma
COPY src/lib/auth/token-core.ts ./src/lib/auth/token-core.ts
COPY src/domain/ledger/chart.ts ./src/domain/ledger/chart.ts
COPY src/domain/money.ts src/domain/dates.ts ./src/domain/
ENV NODE_ENV=production
USER node
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 STORAGE_LOCAL_DIR=/data/storage
RUN mkdir -p /data/storage && chown -R node:node /data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
