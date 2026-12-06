import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { audit } from "@/lib/audit";

/** Physician finalization: only the examining physician can sign off; the record then becomes read-only. */
export const POST = route<{ id: string }>(["exams.finalize"], async (_req, ctx, { id }) => {
  const e = (await prisma.examination.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { _count: { select: { diagnoses: true } } } })) ?? notFound();
  if (e.status !== "DRAFT") throw new HttpError(409, "exams.locked");
  if (ctx.user.role.key !== "DOCTOR" || e.doctorId !== ctx.userId) throw new HttpError(403, "exams.onlyPhysician");
  if (!e.chiefComplaint && !e._count.diagnoses) throw new HttpError(400, "exams.incomplete");
  await prisma.$transaction(async (tx) => {
    await tx.examination.update({ where: { id }, data: { status: "FINALIZED", finalizedAt: new Date(), finalizedById: ctx.userId } });
    if (e.appointmentId) await tx.appointment.updateMany({ where: { id: e.appointmentId, status: { notIn: ["CANCELLED", "NO_SHOW"] } }, data: { status: "COMPLETED" } });
    if (e.heightCm || e.weightKg) await tx.patient.update({ where: { id: e.patientId }, data: { ...(e.heightCm ? { heightCm: e.heightCm } : {}), ...(e.weightKg ? { weightKg: e.weightKg } : {}) } });
  });
  await audit(ctx, { action: "FINALIZE", entity: "Examination", entityId: id, patientId: e.patientId });
  return { ok: true };
});
