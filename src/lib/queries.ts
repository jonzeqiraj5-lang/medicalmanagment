import type { Prisma } from "@prisma/client";
import { blindIndex } from "@/lib/crypto";
import { parseDay, endOfDay } from "@/lib/dates";

export type PatientFilters = { q?: string; gender?: string; ageFrom?: string; ageTo?: string; status?: string; departmentId?: string; registeredFrom?: string };

/** Advanced patient search: name, code, phone, exact personal number (blind index), and filters. */
export function patientWhere(clinicId: string, f: PatientFilters): Prisma.PatientWhereInput {
  const and: Prisma.PatientWhereInput[] = [{ clinicId }];
  const q = f.q?.trim();
  if (q) {
    const words = q.split(/\s+/).filter(Boolean);
    const or: Prisma.PatientWhereInput[] = [
      { code: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { AND: words.map((w) => ({ OR: [{ firstName: { contains: w, mode: "insensitive" as const } }, { lastName: { contains: w, mode: "insensitive" as const } }, { parentName: { contains: w, mode: "insensitive" as const } }] })) },
    ];
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 3) {
      // phone stored as "+383 44 123 456": match on the last digits regardless of spacing
      const tail = digits.replace(/^(383|0)/, "");
      const spaced = tail.length === 8 ? `${tail.slice(0, 2)} ${tail.slice(2, 5)} ${tail.slice(5)}` : tail;
      or.push({ phone: { contains: spaced } });
    }
    if (/^\d{6,20}$/.test(q)) or.push({ personalNumberHash: blindIndex(q) });
    and.push({ OR: or });
  }
  if (f.gender && ["M", "F", "O"].includes(f.gender)) and.push({ gender: f.gender as "M" | "F" | "O" });
  if (f.status === "inactive") and.push({ isActive: false });
  else if (f.status !== "all") and.push({ isActive: true });
  const now = new Date();
  if (f.ageFrom && /^\d+$/.test(f.ageFrom)) and.push({ birthDate: { lte: new Date(Date.UTC(now.getFullYear() - Number(f.ageFrom), now.getMonth(), now.getDate())) } });
  if (f.ageTo && /^\d+$/.test(f.ageTo)) and.push({ birthDate: { gt: new Date(Date.UTC(now.getFullYear() - Number(f.ageTo) - 1, now.getMonth(), now.getDate())) } });
  if (f.departmentId) and.push({ examinations: { some: { departmentId: f.departmentId } } });
  const reg = parseDay(f.registeredFrom);
  if (reg) and.push({ createdAt: { gte: reg } });
  return { AND: and };
}

export const pageParams = (sp: { page?: string }, size = 20) => {
  const page = Math.max(1, Number(sp.page) || 1);
  return { page, size, skip: (page - 1) * size };
};

export function examWhere(clinicId: string, sp: Record<string, string | undefined>, ownDoctor?: string): Prisma.ExaminationWhereInput {
  const q = sp.q?.trim();
  const from = parseDay(sp.from), to = parseDay(sp.to);
  return {
    clinicId,
    ...(ownDoctor ? { doctorId: ownDoctor } : sp.doctorId ? { doctorId: sp.doctorId } : {}),
    ...(sp.departmentId ? { departmentId: sp.departmentId } : {}),
    ...(sp.status ? { status: sp.status as "DRAFT" | "FINALIZED" | "CANCELLED" } : { status: { not: "CANCELLED" } }),
    ...(from || to ? { examinedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: endOfDay(to) } : {}) } } : {}),
    ...(sp.icd ? { diagnoses: { some: { icdCode: { startsWith: sp.icd.toUpperCase() } } } } : {}),
    ...(q ? { OR: [
      { patient: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } },
      { chiefComplaint: { contains: q, mode: "insensitive" } },
      { diagnoses: { some: { description: { contains: q, mode: "insensitive" } } } },
    ] } : {}),
  };
}

