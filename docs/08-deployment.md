# Deployment and operations

## Option A — Docker Compose (recommended)
1. Install Docker Engine + Compose plugin on a Linux server.
2. `git clone …` (or copy the project) and `cp .env.example .env`, then set:
   * `POSTGRES_PASSWORD` — long random string
   * `APP_ENCRYPTION_KEY`, `APP_HMAC_KEY` — `openssl rand -base64 32` each (different values)
   * `APP_URL` — public HTTPS URL
3. `docker compose up -d --build` — builds the image, starts PostgreSQL 17, runs migrations, starts the app on `127.0.0.1:3000`.
4. First administrator: either seed demo data (`docker compose run --rm app npm run db:seed`, then change all passwords) or
   create your own clinic/admin by adapting `prisma/seed.ts`.
5. Reverse proxy with TLS, e.g. Caddy:
   ```
   clinic.example.com {
     reverse_proxy 127.0.0.1:3000 {
       header_up X-Forwarded-For {remote_host}
     }
   }
   ```
6. Health check: `GET /api/health` → `{"ok":true}` (used by the container `HEALTHCHECK`).

## Option B — Node.js + managed PostgreSQL
```bash
npm ci
npx prisma migrate deploy
npm run build
NODE_ENV=production TZ=Europe/Belgrade npm start      # behind a TLS reverse proxy; use systemd/pm2 for restarts
```
Set `DATABASE_URL` with `sslmode=require` for remote databases.

## Backups
* Application backup (encrypted, whole database): `npm run backup` (Docker: `docker compose exec app npm run backup`).
  Files go to `$STORAGE_DIR/backups/*.kjbak`. The super administrator can also create/download them in *Settings → Backups*.
* Schedule daily, e.g. cron: `0 2 * * * cd /opt/kujdesi && docker compose exec -T app npm run backup`.
* Also back up the `storage` volume (encrypted uploads, logos) and keep the encryption key separately.
* For point-in-time recovery use PostgreSQL WAL archiving / managed-database snapshots in addition.
* Restore (stop the app first; replaces ALL data):
  `npm run restore -- /path/backup-….kjbak` (dry check) then the same command with `--yes`.

## Upgrades
`git pull && docker compose up -d --build` — migrations run automatically on start. Back up first.

## Monitoring
* Container health + `/api/health`.
* Application logs: `docker compose logs -f app` (unexpected server errors are logged).
* Review *Settings → Activity log* regularly (failed sign-ins, exports, record access).

## SMS reminders
`SMS_PROVIDER=log` records reminders as sent without contacting any gateway. To send real SMS, implement a provider in
`src/lib/notify.ts` (keep consent checks) and trigger `POST /api/notifications/dispatch` from the UI or a scheduled job.
