# syntax=docker/dockerfile:1.7
# Kujdesi — production image. Build: docker compose build   Run: docker compose up -d
FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
RUN npx prisma generate && npx next build

FROM base AS runtime
ENV NODE_ENV=production TZ=Europe/Belgrade PORT=3000
RUN groupadd --system app && useradd --system --gid app --home /app app \
 && mkdir -p /var/lib/kujdesi/storage && chown -R app:app /var/lib/kujdesi
# Full node_modules: the Prisma CLI (migrations), tsx (seed/backup scripts), fonts and PDF/Excel engines.
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/.next ./.next
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/prisma ./prisma
COPY --from=build --chown=app:app /app/scripts ./scripts
COPY --from=build --chown=app:app /app/src ./src
COPY --from=build --chown=app:app /app/package.json /app/next.config.mjs /app/tsconfig.json ./
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npx prisma migrate deploy && npx next start -p ${PORT}"]
