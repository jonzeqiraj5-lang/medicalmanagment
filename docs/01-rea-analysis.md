# Phase 1 — REA analysis of public iPacienti resources

Analysis date: 2026-12-06. Only publicly reachable resources were inspected. No authentication,
licensing or access control was bypassed; no account was created; no patient data was accessed.

## 1. Sources inspected

| Source | Method | Result |
|---|---|---|
| `https://ipacienti.com/sq` (marketing site) | REA `capture_browser_scenario` (Chromium 155, DOM + accessibility + screenshot), Evidence `ev_76bd1673…9de5` | Next.js App Router + Tailwind site, Montserrat font |
| `/sq/features`, `/sq/price`, `/sq/departments/laboratory` | Built-in browser page text | Verified feature list (below) |
| Public product screenshots `/_next/static/media/{Terminet,iPacientiVizitat,ArkaPhoto,FaturimiPhoto,SmsNjoftimetPhoto}.png` | Downloaded, pixel colors sampled with Pillow per region | Internal UI layout and exact rendered colors |
| `https://my.ipacienti.com/` (public sign-in page, unauthenticated) | HTTP GET of HTML only | ASP.NET Core MVC app; anti-forgery tokens; Google Sign-In; 9 UI languages |
| `my.ipacienti.com/css/main.css`, `responsive.css`, `sb-admin-2.min.css` | HTTP GET (publicly served stylesheets) | Exact CSS color values and component rules |

## 2. Technology observed (informational only — not reused)

* Marketing site: Next.js, Tailwind, Montserrat (`__Montserrat_1f41d9`).
* Web app: ASP.NET Core MVC, Bootstrap 4.3.1 + Start Bootstrap **SB Admin 2 v4.0.6** (MIT template), jQuery,
  toastr notifications, SmartWizard, Quill editor, Font Awesome 4.7/5.8.
* Sign-in posts `Username`/`Password` with `__RequestVerificationToken` (CSRF token) — confirms CSRF protection on forms.

## 3. Verified features (publicly documented)

| Module (Albanian) | Verified public statement |
|---|---|
| Terminet (appointments) | Create, modify, cancel appointments; day / week / month views (“Dita / Java / Muaji”); per-doctor columns; doctor filter (“Zgjedh doktorët”); mini month calendar |
| Pacientët (patients) | Unlimited patients; patient profile with photo, birth date, phone, address, gender, allergies, profession, weight (MT), height (GJT); visit history; printable |
| Vizitat (visits) | Unlimited visits + history; per-visit doctor/department/diagnosis/amount; “Raporti i Mjekut” (doctor report) download |
| Patient stats | Totali i vizitave, Fatura e fundit, Totali i faturuar, Totali i pagesave, Borxhi (debt) |
| Kartela Financiare | Patient financial card tab |
| Arka (daily cash register) | Opening balance (Startimi i ditës), income/visits (Hyrje/Vizita), expenses (Shpenzime), balance (Saldo), status open/closed, “Mbyll arkën”, add income, add expense, transaction log |
| Faturimi (invoicing) | Invoice with patient block, company block (Kompania, Nr.biz./NRU, Nr. Fatures, Data), services table (Shërbimet/Sasia/Çmimi/Total), Subtotal / TVSH / Total, bank details; customizable branding |
| SMS Njoftimet | Automated SMS reminders for appointments, customizable messages |
| Stoku | Inventory: purchases, sales, suppliers, units, categories, warehouses, variants |
| Raportet & Statistikat | Daily, monthly, annual revenue reports |
| Departments | Laborator, Stomatologji, Mjeku i Përgjithshëm, Pediatri, Gjinekologji, Recepsioni, Radiologji, Kirurgji, Neurologji, Kardiologji, Ortopedi, Urologji, Ambulanta, Fizioterapi, Otorinolaringologji |
| Laboratory | LIS integration with analyzers (results flow automatically into patient record) |
| Access | Web + iOS/Android apps; multi-language UI (sq, en, mk, de, it, ar, tr, es, pt) |
| Users | “Përdoruesit” top-level menu (user management) |
| Settings | “Cilësimet” top-level menu |

Marketing claims of GDPR/ISO 27001 compliance were observed on the site; **this project makes no such claim.**

## 4. Features NOT publicly verifiable — implemented independently

Everything below is our own design, not a reproduction of iPacienti behavior: ICD-10 search, structured vitals and BMI,
examination templates, physician finalization workflow, e-prescriptions with medication database, lab reference intervals
by age/sex with abnormal flags and verification, waiting list, drag-and-drop rescheduling, overlap prevention, partial
payments/refunds/discounts, expense categories, revenue by doctor/department/service, roles/permissions matrix, 2FA,
audit/access logs, record revision history, backups/restore, data retention, consent management, certificates,
referrals, document templates, Excel/PDF exports. Stock (Stoku), SMS gateway and LIS device integration are verified
iPacienti features that are **not** implemented here (see `docs/05-feature-comparison.md`).

## 5. Verified interface organization

From the five public product screenshots (rendered at ~2× scale; values below are CSS px):

* **No left sidebar.** Layout = teal header bar (≈64 px) with logo left and user avatar + name + role/department + caret right,
  then a **white horizontal navigation bar** (≈44–48 px) with icon + label items:
  `Vizitat · Shto Vizitë · Pacientët · Përdoruesit · [Faturimi] · Arka · Terminet` left, `Raportet · Cilësimet` right.
  main.css confirms: `.topnav { background: white; display: flex }`, `.topnav a { padding: 12px 14px; font-size: 16px; font-weight: 500; font-family: Montserrat }`,
  collapses to a hamburger below **770 px**.
* Page background light gray; content in white cards (patient card with avatar ring, “Detajet” list with teal labels).
* Lists rendered as white row-cards with soft shadow (`.mytable-row { box-shadow: 0 0 9px rgba(0,0,0,.1) }`), hover turns rows `#66A3ADDB` with white text.
* Calendar: left column = mini month calendar (teal header, weekend in red, today in teal circle) + doctor checkboxes; main = one column per doctor with avatar, 20‑minute slots, events with a 4‑px left border.
* Modals: radius `.8rem`, padding 30 px, overlay `rgba(0,0,0,.4)`, round close button teal on `#E6F8F8`, title 18 px / 500.
* Sign-in: full-screen teal gradient, centered white card radius 20 px, max-width 500 px, title 22 px “Kyçuni në llogarinë tuaj”, links `#09B8B6`, submit hover `#079B9A`, language dropdown top-left.
* Typography: Montserrat (main.css + marketing); SB Admin base Nunito 16 px.

## 6. Verified color palette

`C` = found in publicly served CSS, `P` = sampled from public product-screenshot pixels. All values in `src/styles/tokens.css`.

| Token | HEX | RGB | Source / usage |
|---|---|---|---|
| primary | `#06B8B7` | 6,184,183 | C (gradient stop, modal close) + P (header, active tab, buttons, labels) |
| primary-hover | `#079B9A` | 7,155,154 | C sign-in button hover |
| primary-link | `#09B8B6` | 9,184,182 | C sign-in links, P active nav text |
| gradient start / mid / end | `#239492` / `#06B8B7` / `#07C7C6` | — | C `.bg-gradient-logo(-login)` 90deg 0/32/100 % |
| teal-dark (headings) | `#239492` | 35,148,146 | C `.h1Color`, `.h1ColorAdd` |
| teal-label | `#1AA09E` | 26,160,158 | C `.labels`, `.btn-clear` |
| topnav active (CSS) | `#15A5A3` | 21,165,163 | C `.topnav a.active` |
| accent-bright | `#11CECD` | 17,206,205 | C `.btn-print`, `.btn-save1`, `.btn-change`, `.faEdit` |
| accent-cash | `#1DC2C1` | 29,194,193 | P Arka buttons/title/checkboxes |
| calendar head | `#01C5C1` | 1,197,193 | P mini-calendar header, today circle, checkboxes |
| slate-teal | `#66A3AD` | 102,163,173 | C `.btn-search`, `.item-bg1`, row hover (`#66A3ADDB`) + P calendar active view |
| pale-teal | `#A2CFD4` | — | C `.item-bg3` |
| teal-tint | `#E6F8F8` | — | C modal close bg |
| teal-soft | `#C6EAEA` | — | P stat tile, secondary-button border `#C6EAE9`, text `#96DDDD` |
| orange (save/print) | `#FC9E5B` @ 80 % | — | C `.btn-save`, `.item-bg2`, `.btn-print1` |
| orange-strong | `#FF7000` / tile `#FFCFBA` | — | P “Raporti i Mjekut”, invoiced tile |
| purple | `#7366EF` / tile `#E8E6FC` | — | P visits tile |
| green | `#2BC871` / tile `#DCF6E8` | — | P payments tile |
| red | `#FF0F00` / tile `#F8C3C0` | — | P debt tile, delete icon |
| danger-dark | `#BC1212` | 188,18,18 | P “Mbyll arkën”, cash trash icon |
| alert-red | `#FF1D1B` | — | P allergy value |
| event-green | bg `#CFF0ED`, border `#67D2C5`, title `#2D7970`, time `#2E988C` | — | P calendar |
| event-blue | bg `#B2ECFF`, border `#00BFFF` | — | P calendar |
| weekend | `#C94243` | — | P mini calendar |
| page bg | `#F6F6F6` (`#F0F0F0` Arka) | — | P |
| table head / stripe | `#E9ECEF` / `#F9F9F9` | — | P invoice table |
| divider | `#E8E8E8` / `#E1E1E1` | — | P |
| input border / disabled | `#D1D6D7` / bg `#F6FAFB` border `#CED9D8` | — | C `.textAreaVisit*` |
| text strong / body / muted / th | `#000000` / `#2B2B2B`,`#4A4949` / `#6A6A6A`,`#6C7A89` / `#AAA5A5` | — | P + C |
| nav inactive | `#787676` (P) / `#666666` (C) | — | |
| status dots | `#239593` / `#FFC107` | — | C `.circle-iconSatus1/0` |
| icon accents | `#42C2D8`, `#76CD4D`, `#B198DC`, `#4682B4` | — | C |
| modal secondary btn | text `#777777`, border `#D8D8D8` | — | C |
| Bootstrap semantic (theme) | success `#1CC88A`, info `#36B9CC`, warning `#F6C23E`, danger `#E74A3B`, secondary `#858796` | — | C `:root` in sb-admin-2 |
| Bootstrap `--primary` | `#75A641` | — | C — present but not seen on any rendered internal screen; recorded, not used for UI |
| Notifications (toastr, loaded on sign-in) | success `#51A351`, error `#BD362F`, warning `#F89406`, info `#2F96B4` | — | toastr default CSS |

Shadows (C): card `0 0 7px -1px rgba(77,77,77,1)`, row `0 0 9px rgba(0,0,0,.1)`, dashboard tile `4px 4px 3px -2px rgba(230,230,230,1)`,
dashboard box `0 0 5px 1px rgba(240,237,240,1)`, login card `4px 4px 10px rgba(0,0,0,.2)`, list hover card `3px 3px 10px -4px rgba(200,200,205,1)`.
Radii (C): 4 px inputs/tiles, 5 px small, 6 px report tiles, 15 px round cards, `.8rem` modals, 20 px login card, 999 px pill buttons.
Transitions (C): buttons `all .3s ease-in`, rows `all .15s ease-in-out`, inputs `border-color .15s, box-shadow .15s`.

## 7. Limitations / unknowns

* Internal screens other than the five marketing screenshots (dashboard, settings, users, reports, examination form) were **not** observable without an account. Their layout here follows the verified visual language; if exact matching of those screens is required, an authorized trial account is needed.
* Screenshot pixels are anti-aliased PNG renders; values chosen are the dominant flat-fill pixel in each region.
* Where CSS and screenshots differ (nav active `#15A5A3` vs rendered `#09B8B6`), the rendered screenshot value is used and the CSS value kept as an alternate token.
* Original logo, photos and wording are **not** reused. The app ships under its own name (“Kujdesi”) and own logo.
