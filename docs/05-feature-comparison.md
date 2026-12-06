# Feature comparison

Legend: **V** = verified on public iPacienti resources (docs/01) · **R** = requested in the project brief · ✅ implemented · ◐ partial · ✗ not implemented.

| Area | Feature | V | R | Kujdesi | Notes |
|---|---|:-:|:-:|:-:|---|
| Dashboard | KPIs, revenue by day, appointments by status, upcoming, recent activity, period filter | ◐ | R | ✅ | Internal iPacienti dashboard not publicly visible — own design in the verified visual language |
| Patients | Profile (photo, birth date, phone, address, gender, allergies, profession, height/weight), unlimited records | V | R | ✅ | + parent name, personal number (encrypted), blood group, chronic diseases, histories |
| | Visit history, financial card (total visits, last invoice, invoiced, paid, debt) | V | R | ✅ | Patient page tabs |
| | Documents/photos upload, consents, anonymization, print history | | R | ✅ | Files encrypted at rest, MIME sniffing, 10 MB limit |
| Appointments | Day / week / month, per-doctor columns, doctor filter, mini calendar | V | R | ✅ | |
| | Drag-and-drop rescheduling, overlap prevention, working hours, waiting list | | R | ✅ | 409 on overlap; “force” for outside hours |
| | SMS reminders | V | R | ◐ | Queue + consent + log provider; real gateway adapter must be configured |
| Examinations | Doctor, department, diagnosis, amount, doctor report PDF | V | R | ✅ | |
| | Vitals, BMI, ICD-10, templates with custom fields, physician finalization, revisions | | R | ✅ | ICD-10 seed is a sample list |
| Prescriptions | Medication database, physician approval, allergy warning, PDF | | R | ✅ | Never auto-prescribes; approval requires attestation |
| Departments | 15 departments publicly listed | V | R (22) | ✅ | 22 seeded, admin can add/deactivate |
| Laboratory | Catalog, reference ranges by sex/age, flags, verification, PDF | ◐ | R | ✅ | |
| | LIS / analyzer integration | V | | ✗ | Needs device-specific interfaces (HL7/ASTM) |
| Finance | Invoices (company block, NRU, services table, subtotal/VAT/total, bank details) | V | R | ✅ | VAT configurable, off by default |
| | Partial payments, refunds, discounts, cancellation rules | | R | ✅ | Exact decimals |
| | Daily cash register (opening, income/visits, expenses, balance, close) | V | R | ✅ | Counted cash and difference stored |
| | Expenses by category | ◐ | R | ✅ | |
| | Reports daily/monthly/annual; by doctor/department/service/method | V (revenue) | R | ✅ | Excel + PDF exports |
| Stock (Stoku) | Purchases, sales, suppliers, warehouses | V | | ✗ | Out of scope of the brief |
| Administration | Users, roles/permissions (custom roles), departments, services & pricing | V (menus) | R | ✅ | Anti-escalation rule |
| | Clinic settings, logo, locations, working hours | | R | ✅ | |
| | Exam templates, document templates (per department), medications | | R | ✅ | |
| Documents | A4 PDF with ë/ç, templates, certificates, referrals, history | ◐ | R | ✅ | |
| Security | Argon2id, 2FA (TOTP), CSRF, encryption, rate limiting, audit log, backups | ◐ (CSRF) | R | ✅ | No certification claimed |
| | GDPR-oriented: consents, retention/anonymization, access logging, data minimization in exports | | R | ✅ | Legal review required |
| Platform | Mobile apps (iOS/Android) | V | | ✗ | Responsive web UI only |
| | 9 UI languages | V | R (sq+en) | ◐ | Albanian + English |
| | Multi-clinic | | | ✅ | Super administrator can switch clinics |
