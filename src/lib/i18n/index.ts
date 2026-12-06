import sq, { type Dict } from "./sq";
import en from "./en";

export type Locale = "sq" | "en";
export const dicts: Record<Locale, Dict> = { sq, en };

/** Resolves a dotted key like "patients.title"; falls back to Albanian, then to the key itself. */
export function translate(dict: Dict, key: string, vars?: Record<string, string | number>): string {
  const pick = (d: unknown) => key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), d);
  let v = pick(dict);
  if (typeof v !== "string") v = pick(sq);
  let s = typeof v === "string" ? v : key;
  if (vars) for (const [k, val] of Object.entries(vars)) s = s.replace(`{${k}}`, String(val));
  return s;
}

export type T = (key: string, vars?: Record<string, string | number>) => string;
export const makeT = (locale: Locale): T => (key, vars) => translate(dicts[locale], key, vars);
export type { Dict };
