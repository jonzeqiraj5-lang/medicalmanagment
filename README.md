# Kujdesi: medical practice management

Kujdesi is a web application for clinics and polyclinics. It covers:

- patient records (EMR)
- appointments with a waiting list and reminders
- examinations with ICD-10, vitals and physician finalization
- prescriptions that only a physician can approve
- laboratory orders with reference ranges and verification
- invoicing, payments, refunds, the daily cash register and expenses
- reports and Excel/PDF exports
- roles and permissions, audit log, encrypted backups and privacy tools

The interface is in **Albanian** (default) and **English**. Formats are euro (€), DD.MM.YYYY dates, 24-hour time, Kosovo phone numbers (+383) and the Europe/Belgrade time zone.

> Kujdesi is an independent implementation with its own name, logo and code. Its visual language follows the public
> analysis in [`docs/01-rea-analysis.md`](docs/01-rea-analysis.md). All patient data in this repository is **fictional**.
> No compliance certification (GDPR, ISO 27001, …) is claimed. See [`docs/07-security.md`](docs/07-security.md).

---

## 1. Quick start (local development, no Docker needed)

Requirements: **Node.js 20+** (tested with Node 22) and npm.

```bash
npm install
cp .env.example .env          # then fill the values (see below)
npm run db:local              # terminal 1: starts PostgreSQL 17 on localhost:5433 (embedded, data in ./.data/pg)
npx prisma migrate deploy     # terminal 2: create the schema
npm run db:seed               # fictional demo clinic, 22 departments, users, ~64 patients, 2 weeks of activity
npm run dev                   # http://localhost:3000
```

Minimal `.env` for local development:

```dotenv
DATABASE_URL="postgresql://kujdesi:kujdesi_dev@localhost:5433/kujdesi?schema=public"
APP_ENCRYPTION_KEY="<32 random bytes, base64>"
APP_HMAC_KEY="<32 random bytes, base64>"
APP_URL="http://localhost:3000"
STORAGE_DIR="./storage"
SMS_PROVIDER="log"
```

Generate each key with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
**Keep `APP_ENCRYPTION_KEY` safe.** Encrypted personal numbers, uploaded files and backups cannot be read without it.

If you already run PostgreSQL 15+ yourself, skip `npm run db:local` and point `DATABASE_URL` at your server.

## 2. Development sign-in credentials (fictional demo clinic only)

All demo accounts share the password **`Kujdesi#Demo2026`**. It is defined as `DEMO_PASSWORD` in `prisma/seed.ts`.
Change or remove these accounts before any real use.

| Username | Role | What to try |
|---|---|---|
| `admin` | Clinic administrator | Everything: settings, users, roles, audit log |
| `superadmin` | Super administrator | Everything, plus backups and clinic switching (Profile page) |
| `dr.gashi` | Physician (general medicine) | Examinations, finalization, prescriptions, lab requests |
| `dr.rama`, `dr.ukaj`, `dr.shala`, `dr.krasniqi`, `dr.osmani`, `dr.berisha` | Physicians | Other departments and calendars |
| `infermierja` | Nurse | Patients, appointments, examination drafts (cannot finalize) |
| `recepsioni` | Receptionist | Appointments, invoices, payments, cash register |
| `laboranti` | Laboratory technician | Sample collection, results, verification, test catalog |
| `kontabiliteti` | Accountant | Invoices, refunds, cash register, expenses, financial reports |

## 3. Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build / server |
| `npm test` | Unit tests (Vitest). `TEST_BASE_URL=http://localhost:3000 npm test` also runs HTTP security smoke tests |
| `npm run lint` | Type check (`tsc --noEmit`) |
| `npm run db:local` | Embedded PostgreSQL for development |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Fictional demo data (refuses to run if a clinic already exists) |
| `npm run db:reset` | Drop and recreate the database, then seed (**destroys data**) |
| `npm run backup` | Encrypted logical backup to `$STORAGE_DIR/backups` |
| `npm run restore -- <file> --yes` | Restore a backup (**replaces all data**; without `--yes` it only runs a dry check) |

## 4. Docker

```bash
cp .env.example .env     # set POSTGRES_PASSWORD, APP_ENCRYPTION_KEY, APP_HMAC_KEY, APP_URL
docker compose up -d --build
docker compose run --rm app npm run db:seed     # optional demo data
```

The app listens on `127.0.0.1:3000`. Put a TLS reverse proxy in front of it. See [`docs/08-deployment.md`](docs/08-deployment.md).

## 4b. Windows desktop build (`dist/Kujdesi.exe`)

`node packaging/build-dist.mjs` builds the app and assembles `dist/`:

| Path | Contents |
|---|---|
| `dist/Kujdesi.exe` | Launcher. Double-click it to start Kujdesi |
| `dist/app/` | Production build, dependencies and its own Node runtime. Keep it next to the exe |
| `%LOCALAPPDATA%\Kujdesi\app` | Local copy of `dist/app`, made on first start and after each rebuild. Kujdesi runs from here so that a synced folder (OneDrive) cannot slow it down |
| `%LOCALAPPDATA%\Kujdesi\data` | Database, uploaded files, backups, `kujdesi.log` and `secrets.json` (encryption keys, **back it up**) |

Kujdesi opens in its own app window: Microsoft Edge or Google Chrome in app mode, with no tabs or address bar
and no console window. On first start it creates the database and loads the fictional demo clinic. **Closing
the window stops Kujdesi.** Starting the exe again while it runs just opens another window. Messages go to
`%LOCALAPPDATA%\Kujdesi\data\kujdesi.log`, which opens automatically if startup fails. The server listens on this computer only.
`node packaging/build-dist.mjs --launcher-only` rebuilds only the exe and `start.mjs`. Copy the whole `dist` folder to move it to another
Windows PC; Node.js does not need to be installed there.

## 5. Documentation

| File | Contents |
|---|---|
| [`docs/01-rea-analysis.md`](docs/01-rea-analysis.md) | Analysis of public iPacienti resources (REA): verified features, layout and color palette |
| [`docs/02-architecture.md`](docs/02-architecture.md) | Architecture, folders, request flow, workflows |
| [`docs/03-database.md`](docs/03-database.md) | Data model |
| [`docs/04-api.md`](docs/04-api.md) | REST endpoints and permissions |
| [`docs/05-feature-comparison.md`](docs/05-feature-comparison.md) | Requested vs. verified vs. implemented features |
| [`docs/06-design-tokens.md`](docs/06-design-tokens.md) | Design tokens and UI conventions |
| [`docs/07-security.md`](docs/07-security.md) | Security controls, privacy, known limitations |
| [`docs/08-deployment.md`](docs/08-deployment.md) | Production deployment, backups, operations |
| [`docs/09-user-guide.md`](docs/09-user-guide.md) | Short user guide (Albanian / English) |
| [`docs/10-launch-report.md`](docs/10-launch-report.md) | Launch report: what was verified and what is still open |

## 6. Things to confirm before production

- **Tax:** VAT is off by default and the rate is configurable. No tax rule is hard-coded. Confirm with an accountant.
- **Retention:** the medical-record retention period (default 10 years) must be confirmed with a legal advisor.
- **SMS:** reminders are queued and logged (`SMS_PROVIDER=log`). A real gateway adapter must be added in `src/lib/notify.ts`.
- **Medication catalog and ICD-10 list:** the seed contains a small sample. Load your official national lists.
- **Lab reference ranges** in the seed are generic examples. Each laboratory must enter its own validated ranges.
