import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { rxSchema } from "@/lib/validators";
import { rxDoctor, assertRxRefs } from "@/lib/rx";
import { nextDocNumber } from "@/lib/numbering";
import { audit } from "@/lib/audit";

/** Creates a prescription as DRAFT. It is never valid until the physician approves it. */
export const POST = route(["prescriptions.write"], async (req, ctx) => {
  const d = await body(req, rxSchema);
  const doctorId = await rxDoctor(ctx, d.doctorId);
  await assertRxRefs(ctx, d.patientId, d.examinationId, d.items.map((i) => i.medicationId));
  const rx = await prisma.$transaction(async (tx) => tx.prescription.create({
    data: {
      clinicId: ctx.clinicId, number: await nextDocNumber(tx, ctx.clinicId, "RX"), patientId: d.patientId, doctorId, examinationId: d.examinationId, notes: d.notes,
      items: { create: d.items },
    },
  }));
  await audit(ctx, { action: "CREATE", entity: "Prescription", entityId: rx.id, patientId: d.patientId });
  return { id: rx.id };
});
