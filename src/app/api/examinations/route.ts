import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { examSchema } from "@/lib/validators";
import { resolveDoctor, assertExamRefs, examData, diagnosesData } from "@/lib/exams";
import { audit } from "@/lib/audit";

/** Creates an examination as a DRAFT; it becomes part of the record only after physician finalization. */
export const POST = route(["exams.write"], async (req, ctx) => {
  const d = await body(req, examSchema);
  const doctorId = await resolveDoctor(ctx, d.doctorId);
  await assertExamRefs(ctx, d);
  const diags = await diagnosesData(d.diagnoses);
  const e = await prisma.$transaction(async (tx) => {
    const ex = await tx.examination.create({ data: { ...examData(d), clinicId: ctx.clinicId, patientId: d.patientId, doctorId, diagnoses: { create: diags } } });
    if (d.appointmentId) await tx.appointment.updateMany({ where: { id: d.appointmentId, status: { in: ["SCHEDULED", "CONFIRMED", "ARRIVED"] } }, data: { status: "IN_PROGRESS" } });
    return ex;
  });
  await audit(ctx, { action: "CREATE", entity: "Examination", entityId: e.id, patientId: d.patientId });
  return { id: e.id };
});
