import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { rxSchema } from "@/lib/validators";
import { rxDoctor, assertRxRefs } from "@/lib/rx";
import { audit, revision } from "@/lib/audit";

type P = { id: string };
const load = async (clinicId: string, id: string) => (await prisma.prescription.findFirst({ where: { id, clinicId }, include: { items: true } })) ?? notFound();

export const GET = route<P>(["prescriptions.read"], async (_req, ctx, { id }) => {
  const r = await load(ctx.clinicId, id);
  await audit(ctx, { action: "READ", entity: "Prescription", entityId: id, patientId: r.patientId });
  return r;
});

export const PUT = route<P>(["prescriptions.write"], async (req, ctx, { id }) => {
  const before = await load(ctx.clinicId, id);
  if (before.status !== "DRAFT") throw new HttpError(409, "rx.locked");
  if (ctx.user.role.key === "DOCTOR" && before.doctorId !== ctx.userId) throw new HttpError(403, "forbidden");
  const d = await body(req, rxSchema);
  if (d.patientId !== before.patientId) throw new HttpError(400, "validation", { patientId: ["immutable"] });
  const doctorId = ctx.user.role.key === "DOCTOR" ? before.doctorId : await rxDoctor(ctx, d.doctorId ?? before.doctorId);
  await assertRxRefs(ctx, d.patientId, d.examinationId, d.items.map((i) => i.medicationId));
  const after = await prisma.$transaction(async (tx) => {
    await tx.prescriptionItem.deleteMany({ where: { prescriptionId: id } });
    return tx.prescription.update({ where: { id }, data: { doctorId, examinationId: d.examinationId, notes: d.notes, items: { create: d.items } }, include: { items: true } });
  });
  await revision(ctx, "Prescription", id, before, after, before.patientId);
  await audit(ctx, { action: "UPDATE", entity: "Prescription", entityId: id, patientId: before.patientId });
  return { ok: true };
});

export const DELETE = route<P>(["prescriptions.write"], async (_req, ctx, { id }) => {
  const r = await load(ctx.clinicId, id);
  if (r.status !== "DRAFT") throw new HttpError(409, "rx.locked");
  await prisma.prescription.update({ where: { id }, data: { status: "CANCELLED" } });
  await audit(ctx, { action: "CANCEL", entity: "Prescription", entityId: id, patientId: r.patientId });
  return { ok: true };
});
