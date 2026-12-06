import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { pickRange, flagFor, parseNumeric } from "@/lib/lab";
import { ageYears } from "@/lib/format";
import { audit } from "@/lib/audit";

type P = { id: string };
const load = async (clinicId: string, id: string) =>
  (await prisma.labOrder.findFirst({ where: { id, clinicId }, include: { patient: { select: { id: true, gender: true, birthDate: true } }, results: { include: { labTest: { include: { ranges: true } } } } } })) ?? notFound();

export const GET = route<P>(["lab.read"], async (_req, ctx, { id }) => {
  const o = await load(ctx.clinicId, id);
  await audit(ctx, { action: "READ", entity: "LabOrder", entityId: id, patientId: o.patientId });
  return o;
});

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("collect"), sampleType: z.string().trim().max(60).optional() }),
  z.object({ action: z.literal("results"), results: z.array(z.object({ labTestId: z.string(), value: z.string().trim().max(60).optional().nullable(), comment: z.string().trim().max(300).optional().nullable() })).max(100), notes: z.string().trim().max(1000).optional().nullable() }),
  z.object({ action: z.literal("verify") }),
  z.object({ action: z.literal("cancel") }),
]);

export const PATCH = route<P>(["lab.read"], async (req, ctx, { id }) => {
  const o = await load(ctx.clinicId, id);
  const d = await body(req, schema);
  const need = (p: Parameters<typeof ctx.can>[0]) => { if (!ctx.can(p)) throw new HttpError(403, "forbidden"); };
  if (o.status === "VERIFIED" || o.status === "CANCELLED") throw new HttpError(409, "lab.locked");

  if (d.action === "collect") {
    need("lab.results");
    if (o.status !== "REQUESTED") throw new HttpError(409, "lab.locked");
    await prisma.labOrder.update({ where: { id }, data: { status: "SAMPLE_COLLECTED", collectedAt: new Date(), collectedById: ctx.userId, ...(d.sampleType ? { sampleType: d.sampleType } : {}) } });
  } else if (d.action === "results") {
    need("lab.results");
    if (o.status === "REQUESTED") throw new HttpError(409, "lab.collectFirst");
    const age = ageYears(o.patient.birthDate);
    const byTest = new Map(o.results.map((r) => [r.labTestId, r]));
    await prisma.$transaction(async (tx) => {
      for (const r of d.results) {
        const row = byTest.get(r.labTestId);
        if (!row) continue;
        const value = r.value?.trim() || null;
        const num = parseNumeric(value);
        const range = pickRange(row.labTest.ranges, o.patient.gender, age);
        await tx.labResult.update({
          where: { id: row.id },
          data: {
            value, numericValue: num, unit: row.labTest.unit, comment: r.comment || null,
            refLow: range?.low ?? null, refHigh: range?.high ?? null, refText: range?.text ?? null,
            flag: num != null ? flagFor(num, range) : null,
            enteredById: value ? ctx.userId : null, enteredAt: value ? new Date() : null,
          },
        });
      }
      const filled = await tx.labResult.count({ where: { labOrderId: id, value: { not: null } } });
      await tx.labOrder.update({ where: { id }, data: { status: filled === o.results.length ? "COMPLETED" : filled ? "IN_PROGRESS" : "SAMPLE_COLLECTED", ...(d.notes !== undefined ? { notes: d.notes || null } : {}) } });
    });
  } else if (d.action === "verify") {
    need("lab.verify");
    if (o.status !== "COMPLETED") throw new HttpError(409, "lab.notComplete");
    await prisma.labOrder.update({ where: { id }, data: { status: "VERIFIED", verifiedAt: new Date(), verifiedById: ctx.userId } });
  } else {
    if (!ctx.can("lab.order") && !ctx.can("lab.results")) throw new HttpError(403, "forbidden");
    await prisma.labOrder.update({ where: { id }, data: { status: "CANCELLED" } });
  }
  await audit(ctx, { action: d.action.toUpperCase(), entity: "LabOrder", entityId: id, patientId: o.patientId });
  return { ok: true };
});
