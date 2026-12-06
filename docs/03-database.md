# Data model (PostgreSQL / Prisma)

Full definition: `prisma/schema.prisma`. Every business table carries `clinicId` (multi-clinic). Money columns are `Decimal(12,2)`.

| Area | Models | Notes |
|---|---|---|
| Tenancy & settings | `Clinic`, `Location`, `WorkingHours` | Clinic identifiers, bank data, VAT switch + rate (configurable, default off), invoice prefix/counter, session timeout, retention years, “require 2FA”, slot length |
| Organization | `Department` (22 seeded, admin can add), `Service` (code, price, duration, department) | Departments are deactivated, never deleted |
| Identity | `Role` (permission array; system + custom), `User`, `Session` (SHA-256 of token), `LoginAttempt` (rate limiting, TOTP replay), `DoctorSchedule` | Argon2id hashes, encrypted TOTP secret |
| Patients | `Patient`, `PatientDocument` (encrypted files), `PatientConsent` (SMS, data processing, …) | Personal number encrypted (AES-256-GCM) + HMAC blind index for exact search; anonymization fields |
| Scheduling | `Appointment`, `WaitingListEntry`, `Notification` | Indexed by `(clinicId, startsAt)` and `(doctorId, startsAt)` |
| Clinical | `Icd10Code`, `ExamTemplate`, `Examination`, `ExamDiagnosis`, `RecordRevision` | Vitals, BMI, custom template fields (JSON), status DRAFT/FINALIZED/CANCELLED |
| Prescriptions | `Medication` (global + clinic), `Prescription`, `PrescriptionItem` | Finalized by the prescribing physician only |
| Laboratory | `LabTest`, `LabReferenceRange` (sex, age range, low/high, critical), `LabOrder`, `LabResult` | Flags stored per result |
| Finance | `Invoice`, `InvoiceItem` (doctor/department attribution), `Payment` (PAYMENT/REFUND), `CashSession` (one per clinic per day), `CashEntry` (signed), `Expense` | Totals stored on the invoice, recomputed in transactions |
| Documents | `DocumentTemplate` (type × department), `MedicalCertificate`, `Referral` | |
| Governance | `AuditLog`, `BackupRecord` | |

## Numbering
Per-clinic, per-year counters (`FAT-2026-00001`, `RX-…`, `LAB-…`, patient `P-000001`), computed from the clinic-local date
inside the same transaction as the insert (`src/lib/numbering.ts`).

## Migrations
* Development: `npm run db:migrate:dev` (creates a migration).
* Production: `npm run db:migrate` (`prisma migrate deploy`) — the Docker image runs it on start.
