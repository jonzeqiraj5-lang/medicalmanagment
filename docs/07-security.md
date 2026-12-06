# Security and privacy

> **No certification is claimed.** The controls below are designed with GDPR principles and common health-data
> security practice in mind, but compliance with GDPR, Kosovo Law No. 06/L-082 on Personal Data Protection, ISO 27001
> or any other standard has **not** been independently verified. An assessment by a qualified auditor and legal advisor is
> required before processing real patient data.

## Implemented controls
| Area | Control | Where |
|---|---|---|
| Passwords | Argon2id (m = 19 MiB, t = 2, p = 1); policy ≥ 10 chars with letters + digits; constant-time dummy hash for unknown users | `src/lib/auth/password.ts`, login route |
| Brute force | 5 failures per user / 20 per IP in 15 min → lock 15 min; 2FA, 2FA enrolment and password change limited separately | `src/lib/auth/rateLimit.ts` |
| 2FA | TOTP (RFC 6238, ±1 step), secret encrypted at rest, one-time use of each code (replay protection), clinic policy “require 2FA” enforced on pages and APIs | `/api/me/2fa/*`, `/api/auth/2fa` |
| Sessions | Random 256-bit token, only its SHA-256 stored; HttpOnly, SameSite=Lax, Secure in production; idle timeout (clinic setting, default 30 min) + 12 h absolute; all sessions revoked on password reset / deactivation; other sessions revoked on password change | `src/lib/auth/session.ts` |
| CSRF | Double-submit token (`kj_csrf` SameSite=Strict cookie + `x-csrf-token` header, constant-time compare) on every state-changing API | `src/middleware.ts`, `src/lib/api.ts` |
| Authorization | Permission check on every page and API; tenant isolation by `clinicId` in every query; physician-only finalization of examinations and prescriptions; users cannot grant permissions they do not hold; cannot lock themselves out | `src/lib/auth/*`, `src/lib/users.ts` |
| Encryption at rest | AES-256-GCM for personal ID numbers (+ HMAC-SHA-256 blind index for exact search), TOTP secrets, uploaded documents/photos, backups | `src/lib/crypto.ts`, `src/lib/storage.ts`, `src/lib/backup.ts` |
| Uploads | 10 MB limit, magic-byte sniffing (PDF/PNG/JPEG/WEBP only, client MIME ignored), random server names, stored outside the web root, served with `nosniff` and auth | `src/lib/storage.ts` |
| Transport & headers | HSTS, CSP (`default-src 'self'`, `frame-ancestors 'none'`), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, no `X-Powered-By` | `next.config.mjs` |
| Input validation | Zod schemas on every write endpoint; Prisma parameterized queries; React output escaping | `src/lib/validators.ts`, `src/lib/adminSchemas.ts` |
| Audit | Sign-ins (success/failure), reads of medical records, create/update/delete, finalization, print, export, backup, retention, clinic switch; viewer with filters | `src/lib/audit.ts`, `/settings/audit` |
| Record integrity | Finalized examinations/prescriptions and verified lab results are locked; before/after revisions kept | `RecordRevision` |
| Backups | Encrypted (AES-256-GCM + gzip) whole-database logical backups; restore only via CLI with explicit `--yes`; integrity checked (GCM tag) before anything is changed | `scripts/backup.ts`, `scripts/restore.ts` |
| Privacy (GDPR-oriented) | Consent records (SMS reminders, data processing…), reminders only with consent; patient anonymization; retention job; data minimization in list exports (no personal ID / clinical history); access logging | `src/lib/privacy.ts`, patient page |
| Decision support | Allergy matching only warns; no automatic prescribing | `src/lib/allergy.ts` |

## Operator responsibilities
* Serve only over HTTPS behind a reverse proxy that **overwrites** `X-Forwarded-For` (rate limiting and audit IPs rely on it).
* Generate unique `APP_ENCRYPTION_KEY` / `APP_HMAC_KEY` per installation; store them in a secret manager and keep an offline copy.
  Losing the encryption key makes encrypted fields, files and backups unrecoverable. Rotating it requires re-encryption (not automated).
* Remove or change all demo accounts; enable “Require 2FA for everyone” in clinic settings.
* Keep off-site copies of backups and test restores regularly.
* Confirm retention periods, VAT and legal document wording with qualified advisors.
* Keep dependencies patched (`npm audit`, base image updates).

## Known limitations
* No field-level encryption of free-text clinical notes (database-level/disk encryption is recommended).
* SMS gateway, e-mail, LIS/analyzer and national e-prescription integrations are not included.
* Key rotation and point-in-time recovery (WAL archiving) are not automated; use PostgreSQL tooling for PITR in production.
* `style-src 'unsafe-inline'`/`script-src 'unsafe-inline'` are required by the framework runtime; a nonce-based CSP would be stricter.
