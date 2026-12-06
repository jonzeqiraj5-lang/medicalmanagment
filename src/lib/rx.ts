import { prisma } from "@/lib/db";
import { HttpError, type Ctx } from "@/lib/auth/context";

/** The prescribing physician: doctors prescribe as themselves; other staff may only prepare a
 *  draft on behalf of a named physician, who must approve it. */
export async function rxDoctor(ctx: Ctx, requested?: string | null) {
  if (ctx.user.role.key === "DOCTOR") return ctx.userId;
  if (!requested) throw new HttpError(400, "validation", { doctorId: ["required"] });
  const d = await prisma.user.findFirst({ where: { id: requested, clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true } });
  if (!d) throw new HttpError(400, "validation", { doctorId: ["invalid"] });
  return d.id;
}

export async function assertRxRefs(ctx: Ctx, patientId: string, examinationId: string | null, medicationIds: (string | null)[]) {
  const p = await prisma.patient.findFirst({ where: { id: patientId, clinicId: ctx.clinicId, isActive: true }, select: { id: true } });
  if (!p) throw new HttpError(400, "validation", { patientId: ["invalid"] });
  if (examinationId && !(await prisma.examination.findFirst({ where: { id: examinationId, clinicId: ctx.clinicId, patientId }, select: { id: true } }))) throw new HttpError(400, "validation", { examinationId: ["invalid"] });
  const ids = medicationIds.filter(Boolean) as string[];
  if (ids.length) {
    const n = await prisma.medication.count({ where: { id: { in: ids }, OR: [{ clinicId: null }, { clinicId: ctx.clinicId }] } });
    if (n !== new Set(ids).size) throw new HttpError(400, "validation", { items: ["medication"] });
  }
}
