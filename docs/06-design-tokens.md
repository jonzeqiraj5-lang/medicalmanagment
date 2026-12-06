# Design tokens and UI conventions

Source of truth: `src/styles/tokens.css` (CSS variables `--c-*`) mapped into Tailwind in `tailwind.config.ts`. The default Tailwind palette is removed, so only verified tokens can be used.
Every value comes from the verified palette in `docs/01-rea-analysis.md` §6 (CSS or screenshot pixels).

| Token (Tailwind) | Value | Use |
|---|---|---|
| `primary` | `#06B8B7` | Header, primary buttons, active tabs, links |
| `primary-hover` | `#079B9A` | Button hover |
| `teal-dark` | `#239492` | Headings, card titles |
| `primary-tint` / `primary-soft` | `#E6F8F8` / `#C6EAEA` | Hover backgrounds, tiles |
| `teal-cash` | `#1DC2C1` | Cash register actions |
| `teal-cal` | `#01C5C1` | Calendar header, today marker |
| `teal-slate` | `#66A3AD` | Secondary actions, row hover |
| `orange` / `orange-bg` | `#FF7000` / `#FFCFBA` | Warnings, print, invoiced tile |
| `purple` / `purple-bg` | `#7366EF` / `#E8E6FC` | Visits tile, completed |
| `green` / `green-bg` | `#2BC871` / `#DCF6E8` | Payments, success, normal results |
| `red` / `red-dark` / `red-bg` | `#FF0F00` / `#BC1212` / `#F8C3C0` | Debt, destructive actions, critical results |
| `evt-green-bg/-border`, `evt-blue-bg/-border`, `evt-title` | `#CFF0ED`/`#67D2C5`/`#2D7970`, `#B2ECFF`/`#00BFFF` | Calendar events |
| `page` | `#F6F6F6` | Page background |
| `th-bg` / stripe | `#E9ECEF` / `#F9F9F9` | Table header / zebra |
| `divider` | `#E8E8E8` | Borders |
| `ink-strong` / `ink` / `ink-2` / `ink-muted` | `#000` / `#2B2B2B` / `#4A4949` / `#6A6A6A` | Text |

Typography: Montserrat (self-hosted via `@fontsource/montserrat`; also embedded in PDFs).
Radii: 4 px inputs/tiles, 15 px cards, 0.8 rem modals, 20 px login card, pill buttons. Shadows: `shadow-row`, `shadow-tile`, `shadow-box` (verified values).

Layout conventions (verified): teal header with logo + user block, white horizontal icon navigation (no sidebar; collapses below 770 px),
white cards on light-gray background, row-cards for lists, modal with round teal close button, Arka tiles
(Startimi i ditës / Hyrje-Vizita / Shpenzime / Saldo). Settings use a secondary left navigation inside the content area.

Accessibility: labels bound to inputs (`useId`/`htmlFor`), `aria-label` on icon buttons, `role="alert"` for warnings,
in-app confirmation dialog (`role="alertdialog"`) instead of `window.confirm`, visible focus rings, color is never the only status signal
(badges carry text; lab flags carry letters).
