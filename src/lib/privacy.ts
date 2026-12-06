import { prisma } from "@/lib/db";
import { removeFile } from "@/lib/storage";

/** Irreversibly strips identifying data from a patient and deletes their uploaded files. */
export async function anonymizePatient(id: string) {
  const docs = await prisma.patientDocument.findMany({ where: { patientId: id }, select: { storageKey: true } });
  const p = await prisma.patient.findUnique({ where: { id }, select: { photoPath: true, code: true } });
  for (const d of docs) await removeFile(d.storageKey);
  if (p?.photoPath) await removeFile(p.photoPath);
  await prisma.$transaction([
    prisma.patientDocument.deleteMany({ where: { patientId: id } }),
    prisma.patient.update({
      where: { id },
      data: {
        firstName: "Anonim", lastName: p?.code ?? "—", parentName: null, personalNumberEnc: null, personalNumberHash: null,
        address: null, city: null, phone: null, email: null, occupation: null, photoPath: null, notes: null,
        birthDate: null, isActive: false, anonymizedAt: new Date(),
      },
    }),
    prisma.notification.deleteMany({ where: { appointment: { patientId: id }, status: "PENDING" } }),
  ]);
}

/** Retention job: anonymizes inactive patients with no activity for longer than the retention period. */
export async function runRetention(clinicId: string, years: number) {
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - years);
  const candidates = await prisma.patient.findMany({
    where: {
      clinicId, anonymizedAt: null, updatedAt: { lt: cutoff },
      appointments: { none: { startsAt: { gte: cutoff } } },
      examinations: { none: { examinedAt: { gte: cutoff } } },
      invoices: { none: { issueDate: { gte: cutoff } } },
    },
    select: { id: true },
  });
  for (const c of candidates) await anonymizePatient(c.id);
  return candidates.length;
}
