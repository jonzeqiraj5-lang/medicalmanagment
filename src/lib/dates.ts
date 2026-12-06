// Server-side date helpers. process.env.TZ is pinned to Europe/Belgrade in src/lib/db.ts,
// so local-time constructors produce clinic-local instants.

export function parseDay(v: string | undefined | null): Date | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
export const startOfYear = (d: Date) => new Date(d.getFullYear(), 0, 1);
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Date range from ?from=&to= (inclusive days). Defaults to the current month. */
export function rangeFromQuery(sp: { from?: string; to?: string }, fallback: "month" | "today" | "year" = "month") {
  const now = new Date();
  const defFrom = fallback === "today" ? startOfDay(now) : fallback === "year" ? startOfYear(now) : startOfMonth(now);
  const from = parseDay(sp.from) ?? defFrom;
  const toDay = parseDay(sp.to) ?? startOfDay(now);
  return { from: startOfDay(from), to: endOfDay(toDay), fromStr: ymd(from), toStr: ymd(toDay) };
}

/** Converts a DATE column value (UTC midnight) into a local Date for comparisons, and back. */
export const dateColumn = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
