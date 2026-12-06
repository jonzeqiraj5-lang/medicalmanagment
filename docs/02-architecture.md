# Architecture

## Stack
| Layer | Choice |
|---|---|
| UI + server | Next.js 15 (App Router, React 19, Server Components), TypeScript strict |
| Styling | Tailwind CSS 3 with the palette replaced by verified design tokens (`src/styles/tokens.css`, `tailwind.config.ts`) |
| Database | PostgreSQL 15+ via Prisma 6 (migrations in `prisma/migrations`) |
| Documents | PDFKit (A4, embedded Montserrat fonts for full Albanian glyph support: ë, ç) |
| Spreadsheets | ExcelJS |
| Auth | Own session store (DB), Argon2id (`@node-rs/argon2`), TOTP 2FA (`otplib`) |
| Tests | Vitest |
| Deployment | Docker (Node 22) + PostgreSQL 17 (`docker-compose.yml`) |

## Folder layout
```
prisma/            schema.prisma, migrations, seed.ts (fictional data), seed-data.ts (departments, ICD-10 sample, medications, lab tests)
scripts/           local-postgres.ts (embedded PG for dev), backup.ts, restore.ts, render-samples.ts (PDF QA)
src/middleware.ts  CSRF cookie issuance + redirect of visitors without a session cookie
src/app/(app)/     authenticated pages (dashboard, patients, appointments, examinations, prescriptions, laboratory, finance, reports, settings, profile)
src/app/login/     sign-in + 2FA step
src/app/api/       JSON API (see docs/04-api.md)
src/components/    AppShell (header + horizontal nav), ui.tsx (inputs, DateInput/TimeInput, modal, tiles, badges), providers (i18n, toasts, confirm dialog)
src/lib/           domain logic: finance.ts (Decimal money), appointments.ts (overlap/schedule), exams.ts, rx.ts, lab.ts/labFlags.ts,
                   invoices.ts, cash.ts, reports.ts, exporters.ts/exportKinds.ts, pdf.ts/documents.ts, backup.ts, privacy.ts,
                   crypto.ts, storage.ts, audit.ts, auth/* (session, context, permissions, password, rate limit), i18n/* (sq, en)
tests/             unit tests + optional HTTP smoke tests
```

## Request flow
1. **Middleware** issues a random `kj_csrf` cookie (SameSite=Strict) and sends visitors without `kj_session` to `/login` (API → 401).
2. **Pages** call `requirePage(...permissions)`: loads the session from the DB (hash of the cookie token), checks idle timeout,
   absolute lifetime (12 h), active user, clinic policy “2FA required”, and every listed permission; otherwise redirects.
3. **API routes** are wrapped in `route(permissions, handler)`: CSRF double-submit check (`x-csrf-token` header must equal the cookie,
   constant-time compare) → authentication → permissions → handler → JSON. Zod, Prisma and `HttpError` errors are mapped to
   `{ error: "<i18n key>", fields? }` with proper status codes. Every query is scoped by `clinicId` (multi-tenant).
4. **Auditing**: `audit()` writes `AuditLog` rows for sign-in, reads of medical records, changes, finalization, printing, exports,
   backups and retention runs. `revision()` stores before/after snapshots of medical records.

## Key workflows
* **Appointments**: Serializable transactions + `assertNoOverlap` (same doctor, overlapping interval, not cancelled) → 409.
  Outside the doctor’s schedule → 409 unless “force” is confirmed. Drag-and-drop moves call `PATCH {action:"move"}`.
  Reminders are queued only with an active SMS consent and a phone number.
* **Examinations**: DRAFT → FINALIZED. Only the examining physician (role DOCTOR, own record) can finalize; finalized records are locked.
  BMI is computed on the server; diagnoses link to ICD-10 codes (one primary).
* **Prescriptions**: drafts can be prepared by others, but **approval requires the prescribing physician** and an explicit attestation
  (`{attest:true}`). Nothing is ever prescribed automatically; allergy matching only warns.
* **Laboratory**: REQUESTED → SAMPLE_COLLECTED → IN_PROGRESS → COMPLETED → VERIFIED. Reference ranges chosen by sex/age; flags L/H/LL/HH.
  Verified results are locked.
* **Finance**: all money is `Decimal(12,2)` and computed with decimal.js (never floats). Partial payments, refunds (separate permission),
  cancellation only without net payments, cash payments post to the day’s open register. Closing the register stores the counted cash
  and the difference.
* **Documents**: one PDF engine (`renderPdf`) with clinic header/logo, per-type and per-department templates, signature lines, page numbers.

## Internationalization
`src/lib/i18n/sq.ts` (primary) and `en.ts` with the same keys. The user’s language is stored on the user and in a cookie.
Dates/times are formatted in `Europe/Belgrade` regardless of the browser (`src/lib/format.ts`); date inputs are custom
DD.MM.YYYY / 24-hour fields so the browser locale cannot change the format.
