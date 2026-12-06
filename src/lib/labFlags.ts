// Client-safe (no Prisma import): abnormal-result flag from a value and a reference interval.
export type Flag = "N" | "L" | "H" | "LL" | "HH" | null;
type Num = number | string | { toString(): string } | null | undefined;
const n = (v: Num) => (v == null || v === "" ? null : Number(v.toString()));

export function flagFor(value: Num, r: { low: Num; high: Num; criticalLow: Num; criticalHigh: Num } | null): Flag {
  const v = n(value);
  if (v == null || Number.isNaN(v) || !r) return null;
  const [lo, hi, cl, ch] = [n(r.low), n(r.high), n(r.criticalLow), n(r.criticalHigh)];
  if (cl != null && v < cl) return "LL";
  if (ch != null && v > ch) return "HH";
  if (lo != null && v < lo) return "L";
  if (hi != null && v > hi) return "H";
  if (lo == null && hi == null) return null;
  return "N";
}
