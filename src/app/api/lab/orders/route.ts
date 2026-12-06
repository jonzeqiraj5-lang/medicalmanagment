import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { nextLabNumber } from "@/lib/numbering";
import { createInvoice } from "@/lib/invoices";
import { audit } from "@/lib/audit";

const schema = z.object({
  patientId: z.string().min(1),
  examinationId: z.string().optional().nullable().transform((v) => v || null),
  testIds: z.array(z.string()).min(1).max(60),
  notes: z.string().trim().max(1000).optional().nullable(),
  bill: z.boolean().default(false),
});

/** Lab request: automatically linked to the patient (and visit), one result row per requested test. */
export const POST = route(["lab.order"], async (req, ctx) => {
  const d = await body(req, schema);
  const patient = await prisma.patient.findFirst({ where: { id: d.patientId, clinicId: ctx.clinicId, isActive: true }, select: { id: true } });
  if (!patient) throw new HttpError(400, "validation", { patientId: ["invalid"] });
  const exam = d.examinationId ? await prisma.examination.findFirst({ where: { id: d.examinationId, clinicId: ctx.clinicId, patientId: d.patientId }, select: { id: true, doctorId: true } }) : null;
  if (d.examinationId && !exam) throw new HttpError(400, "validation", { examinationId: ["invalid"] });
  const tests = await prisma.labTest.findMany({ where: { id: { in: d.testIds }, clinicId: ctx.clinicId, isActive: true } });
  if (tests.length !== new Set(d.testIds).size) throw new HttpError(400, "validation", { testIds: ["invalid"] });
  if (d.bill && !ctx.can("finance.invoice")) throw new HttpError(403, "forbidden");
  const types = [...new Set(tests.map((x) => x.sampleType))];
  const order = await prisma.$transaction(async (tx) => {
    const { number, sampleCode } = await nextLabNumber(tx, ctx.clinicId);
    let invoiceId: string | null = null;
    if (d.bill) {
      const inv = await createInvoice(tx, ctx, { patientId: d.patientId, doctorId: exam?.doctorId ?? null, notes: number, items: tests.map((x) => ({ description: `${x.name} (${x.code})`, quantity: 1, unitPrice: x.price.toString(), departmentId: x.departmentId })) });
      invoiceId = inv.id;
    }
    return tx.labOrder.create({
      data: {
        clinicId: ctx.clinicId, number, sampleCode, sampleType: types.join(", "), patientId: d.patientId, orderedById: ctx.userId, examinationId: exam?.id ?? null,
        notes: d.notes || null, invoiceId, results: { create: tests.map((x) => ({ labTestId: x.id, unit: x.unit })) },
      },
    });
  });
  await audit(ctx, { action: "CREATE", entity: "LabOrder", entityId: order.id, patientId: d.patientId, details: { tests: tests.length, billed: d.bill } });
  return { id: order.id };
});
