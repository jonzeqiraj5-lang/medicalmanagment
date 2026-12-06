// Formatting helpers shared by server and client. Kosovo conventions: DD.MM.YYYY, 24-hour clock,
// Europe/Belgrade time zone, Euro currency.

export const TZ = "Europe/Belgrade";

function parts(d: Date) {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute") };
}

type DateIn = Date | string | null | undefined;
const toDate = (v: DateIn) => (v == null || v === "" ? null : v instanceof Date ? v : new Date(v));

export function fmtDate(v: DateIn): string {
  const d = toDate(v);
  if (!d || isNaN(d.getTime())) return "";
  const p = parts(d);
  return `${p.d}.${p.m}.${p.y}`;
}

/** For DATE columns (stored as UTC midnight) — format without time-zone shifting. */
export function fmtDay(v: DateIn): string {
  const d = toDate(v);
  if (!d || isNaN(d.getTime())) return "";
  const iso = d.toISOString().slice(0, 10).split("-");
  return `${iso[2]}.${iso[1]}.${iso[0]}`;
}

export function fmtTime(v: DateIn): string {
  const d = toDate(v);
  if (!d || isNaN(d.getTime())) return "";
  const p = parts(d);
  return `${p.h}:${p.min}`;
}

export const fmtDateTime = (v: DateIn) => (toDate(v) ? `${fmtDate(v)} ${fmtTime(v)}` : "");

/** yyyy-mm-dd of the instant in the clinic time zone (for <input type="date">). */
export function isoDay(v: DateIn): string {
  const d = toDate(v);
  if (!d) return "";
  const p = parts(d);
  return `${p.y}-${p.m}-${p.d}`;
}

export function fmtMoney(v: string | number | { toString(): string } | null | undefined, currency = "EUR"): string {
  const n = v == null || v === "" ? 0 : Number(v.toString());
  const s = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  return currency === "EUR" ? `${s} €` : `${s} ${currency}`;
}

export function ageYears(birth: DateIn, at: Date = new Date()): number | null {
  const b = toDate(birth);
  if (!b) return null;
  let a = at.getUTCFullYear() - b.getUTCFullYear();
  const m = at.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && at.getUTCDate() < b.getUTCDate())) a--;
  return a;
}

/** Kosovo phone numbers: +383 4x xxx xxx (mobile) or 03x/02x landlines; accepts local 04x form. */
export function normalizeKosovoPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  let n = digits.startsWith("+") ? digits.slice(1) : digits.startsWith("00") ? digits.slice(2) : digits;
  if (n.startsWith("383")) n = n.slice(3);
  else if (n.startsWith("0")) n = n.slice(1);
  else if (digits.startsWith("+")) return digits.length >= 8 ? digits : null; // foreign number kept as-is
  if (!/^\d{8}$/.test(n)) return null;
  return `+383 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`;
}

export function bmi(heightCm?: number | null, weightKg?: number | null): number | null {
  if (!heightCm || !weightKg || heightCm <= 0) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 100) / 100;
}

export function bmiCategory(v: number | null): "under" | "normal" | "over" | "obese" | null {
  if (v == null) return null;
  if (v < 18.5) return "under";
  if (v < 25) return "normal";
  if (v < 30) return "over";
  return "obese";
}
