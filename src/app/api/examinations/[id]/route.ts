import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { examSchema } from "@/lib/validators";
import { resolveDoctor, assertExamRefs, examData, diagnosesData } from "@/lib/exams";
import { audit, revision } from "@/lib/audit";

type P = { id: string };
const load = async (clinicId: string, id: string) => (await prisma.examination.findFirst({ where: { id, clinicId }, include: { diagnoses: true } })) ?? notFound();

export const GET = route<P>(["exams.read"], async (_req, ctx, { id }) => {
  const e = await load(ctx.clinicId, id);
  await audit(ctx, { action: "READ", entity: "Examination", entityId: id, patientId: e.patientId });
  return e;
});

/** Drafts only: finalized examinations are immutable. */
export const PUT = route<P>(["exams.write"], async (req, ctx, { id }) => {
  const before = await load(ctx.clinicId, id);
  if (before.status !== "DRAFT") throw new HttpError(409, "exams.locked");
  if (ctx.user.role.key === "DOCTOR" && before.doctorId !== ctx.userId) throw new HttpError(403, "forbidden");
  const d = await body(req, examSchema);
  if (d.patientId !== before.patientId) throw new HttpError(400, "validation", { patientId: ["immutable"] });
  const doctorId = ctx.user.role.key === "DOCTOR" ? before.doctorId : await resolveDoctor(ctx, d.doctorId ?? before.doctorId);
  await assertExamRefs(ctx, d);
  const diags = await diagnosesData(d.diagnoses);
  const after = await prisma.$transaction(async (tx) => {
    await tx.examDiagnosis.deleteMany({ where: { examinationId: id } });
    return tx.examination.update({ where: { id }, data: { ...examData(d), doctorId, diagnoses: { create: diags } }, include: { diagnoses: true } });
  });
  await revision(ctx, "Examination", id, before, after, before.patientId);
  await audit(ctx, { action: "UPDATE", entity: "Examination", entityId: id, patientId: before.patientId });
  return { ok: true };
});

/** Cancels a draft (kept for the audit trail). */
export const DELETE = route<P>(["exams.write"], async (_req, ctx, { id }) => {
  const e = await load(ctx.clinicId, id);
  if (e.status !== "DRAFT") throw new HttpError(409, "exams.locked");
  await prisma.examination.update({ where: { id }, data: { status: "CANCELLED" } });
  await audit(ctx, { action: "CANCEL", entity: "Examination", entityId: id, patientId: e.patientId });
  return { ok: true };
});
