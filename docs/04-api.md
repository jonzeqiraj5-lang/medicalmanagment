# API reference

All endpoints are same-origin JSON under `/api`. **There are no public endpoints that return patient data.**

Common rules
* Authentication: `kj_session` cookie (HttpOnly, SameSite=Lax, Secure in production). Unauthenticated → `401`.
* CSRF: every request through `route()` must send `x-csrf-token` equal to the `kj_csrf` cookie → otherwise `403`.
* Authorization: permission keys below; missing → `403 {"error":"forbidden"}`. All data is scoped to the session’s clinic.
* Errors: `{ "error": "<code or i18n key>", "fields"?: { field: [messages] } }`; `400` validation, `404`, `409` conflict/locked/duplicate, `429` rate limit.
* Dates `YYYY-MM-DD`; money as strings with up to 2 decimals (`"25,50"` or `"25.50"`).

Public (no session): `POST /api/auth/login`, `POST /api/auth/2fa` (pending-2FA session only), `POST /api/locale`, `GET /api/health` (returns only `{ok}`).

| Endpoint | Methods | Permission |
|---|---|---|
| `/api/auth/logout` | POST | session |
| `/api/me/profile` · `/api/me/password` · `/api/me/2fa/{setup,enable,disable}` | PUT · POST | session (own account) |
| `/api/clinics/switch` | POST | super administrator |
| `/api/patients` | GET (search) · POST | patients.read · patients.write |
| `/api/patients/[id]` | GET · PUT · PATCH · DELETE | patients.read · patients.write · patients.write · patients.delete |
| `/api/patients/[id]/anonymize` | POST | patients.delete |
| `/api/patients/[id]/photo` · `/documents` · `/consents` | GET/POST · POST · POST | patients.read / patients.write |
| `/api/documents/[id]` · `/api/consents/[id]` | GET/DELETE · DELETE | patients.read / patients.write |
| `/api/appointments` | GET (≤45 days) · POST | appointments.read · appointments.write |
| `/api/appointments/[id]` | GET · PUT · PATCH (`move`, `status`) | appointments.read · appointments.write |
| `/api/waiting-list`, `/api/waiting-list/[id]` | GET/POST · DELETE | appointments.read / appointments.write |
| `/api/notifications/dispatch` | GET · POST | appointments.read · appointments.write |
| `/api/icd10` | GET | exams.read |
| `/api/exam-templates`, `/[id]` | GET · POST/PUT/DELETE | exams.read · templates.manage |
| `/api/examinations`, `/[id]` | POST · GET/PUT/DELETE | exams.write · exams.read/exams.write |
| `/api/examinations/[id]/finalize` | POST | exams.finalize + examining physician |
| `/api/medications`, `/[id]` | GET · POST/PATCH | prescriptions.read · admin.settings |
| `/api/prescriptions`, `/[id]` | POST · GET/PUT/DELETE | prescriptions.write · prescriptions.read/write |
| `/api/prescriptions/[id]/finalize` | POST `{attest:true}` | prescriptions.finalize + prescribing physician |
| `/api/lab/tests`, `/[id]` | GET/POST · PUT | lab.read/lab.catalog |
| `/api/lab/orders` | POST | lab.order |
| `/api/lab/orders/[id]` | GET · PATCH (`collect`, `results`, `verify`, `cancel`) | lab.read + lab.results / lab.verify per action |
| `/api/certificates`, `/api/referrals` | POST | documents.issue |
| `/api/invoices`, `/[id]` | POST · PUT/PATCH(`cancel`) | finance.invoice |
| `/api/invoices/[id]/payments` | POST (`PAYMENT`/`REFUND`) | finance.payment (+ finance.refund for refunds) |
| `/api/cash` | POST (`open`, `close`, `income`, `expense`) | finance.cash (+ finance.expenses) |
| `/api/expenses`, `/[id]` | POST · DELETE | finance.expenses |
| `/api/export/[kind]?format=xlsx\|pdf` | GET | patients → patients.export; examinations, appointments → reports.view; invoices, payments, expenses → finance.read; financial → reports.view or finance.read |
| `/api/pdf/[type]/[id]` | GET | per type (exam/history → exams.read, prescription → prescriptions.read, lab → lab.read, invoice/receipt → finance.read, certificate/referral → documents.issue) |
| `/api/departments`, `/[id]` | GET · POST/PUT | session · admin.departments |
| `/api/services`, `/[id]` | POST · PUT | admin.services |
| `/api/users`, `/[id]` | POST · PUT/PATCH (`resetPassword`, `reset2fa`, `unlock`, `setActive`) | admin.users (cannot grant permissions the actor lacks) |
| `/api/roles`, `/[id]` | POST · PUT/DELETE | admin.roles (custom roles only) |
| `/api/doc-templates` | PUT | admin.doctemplates |
| `/api/settings/clinic` · `/hours` · `/locations` · `/logo` | PUT · PUT · POST/PUT · GET/POST/DELETE | admin.settings |
| `/api/backups`, `/[id]` | POST · GET (download) | backup.manage + super administrator |
| `/api/privacy/retention` | POST | admin.settings |

Every read of a medical record, export, print and change is written to the audit log.
