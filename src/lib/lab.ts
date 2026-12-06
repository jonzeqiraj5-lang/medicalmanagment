import { Prisma, type Gender, type LabReferenceRange } from "@prisma/client";

/** Picks the most specific reference interval for the patient's sex and age (sex-specific beats generic). */
export function pickRange(ranges: LabReferenceRange[], sex: Gender | null | undefined, ageYears: number | null) {
  const age = ageYears ?? 30;
  const fits = ranges.filter(
    (r) => (r.sex == null || r.sex === sex) && Number(r.ageMinYears) <= age && age < Number(r.ageMaxYears),
  );
  const span = (r: LabReferenceRange) => Number(r.ageMaxYears) - Number(r.ageMinYears);
  fits.sort((a, b) => (a.sex ? 0 : 1) - (b.sex ? 0 : 1) || span(a) - span(b));
  return fits[0] ?? null;
}

export { flagFor, type Flag } from "./labFlags";

export function parseNumeric(raw: string | null | undefined): Prisma.Decimal | null {
  if (raw == null) return null;
  const s = raw.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return new Prisma.Decimal(s);
}
