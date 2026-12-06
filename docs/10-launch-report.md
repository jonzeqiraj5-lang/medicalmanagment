# Launch report: Kujdesi (development build)

Date: 06.12.2026

## Running locally
| Item | Value |
|---|---|
| Application | http://localhost:3000 (`npm run dev`) |
| Database | PostgreSQL 17 (embedded) on `localhost:5433`, database `kujdesi` (`npm run db:local`) |
| Sign-in | Usernames and the shared demo password are in `README.md` §2 (`DEMO_PASSWORD` in `prisma/seed.ts`). All data is fictional |
| Health | `GET /api/health` → `{"ok":true}` |

## Verification performed
- `tsc --noEmit`: clean.
- `next build` (production): succeeded; all 37 pages and 66 API routes compiled.
- `npm test`: **32/32 passed**:
  - unit tests for exact-decimal finance, invoice status and balance, lab flags, allergy warnings, BMI, Kosovo phones, Albanian date/money formats, encryption/tamper detection, Argon2id, RBAC separation and admin validation
  - HTTP smoke tests: security headers, 401 for patient endpoints without a session, login redirect, CSRF rejection
- Browser checks (built-in browser, real UI):
  - calendar day/week/month views, creating appointments, drag-and-drop moves
  - examination draft → physician finalization
  - prescription approval with attestation; allergy alert
  - lab collect → results (automatic flags) → verify, then locked
  - invoice with line discount → partial cash payment → refund → card payment → PAID
  - daily cash register: open, income, expense, close with counted cash and difference
  - reports and all 12 Excel/PDF exports
  - all settings pages and the profile page
- API security checks:
  - 409 on appointment overlap and outside working hours
  - 400 on overpayment and over-refund
  - 409 for a cash payment on a closed register
  - 403 for privilege escalation (granting roles or resetting an admin password beyond your own permissions)
  - 409 when an admin tries to deactivate themselves
  - 403 for a non-super-admin backup
  - 2FA enrolment and login with a TOTP code; codes are single-use
  - password-change validation
- Backup → restore round trip on the development database: 40 tables, 8,002 rows.
- PDF rendering checked visually: exam report, invoice, lab report, financial report (A4, ë/ç correct).

## Not included / needs a decision before production
- Real SMS gateway (reminders are queued and logged only).
- LIS/analyzer integration, stock/inventory, mobile apps.
- Official ICD-10 and medication lists; laboratory-validated reference ranges.
- Legal review of retention, consent texts and document wording; accountant review of VAT settings.
- Independent security and privacy assessment. **No compliance certification is claimed.**
- Docker files are written but were not built here, because Docker is not installed on this machine.

## Documentation
`README.md` and `docs/01`–`docs/10`: REA analysis, architecture, database, API, feature comparison, design tokens, security, deployment, user guide.
