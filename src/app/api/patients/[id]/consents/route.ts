import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { audit } from "@/lib/audit";

const schema = z.object({
  type: z.enum(["TREATMENT", "DATA_PROCESSING", "SMS_REMINDERS", "PHOTO", "RESEARCH"]),
  version: z.string().trim().max(20).default("1.0"),
  notes: z.string().trim().max(1000).optional().nullable(),
  documentId: z.string().optional().nullable(),
});

export const POST = route<{ id: string }>(["patients.write"], async (req, ctx, { id }) => {
  const d = await body(req, schema);
  const p = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId }, select: { id: true } });
  if (!p) notFound();
  const c = await prisma.patientConsent.create({ data: { patientId: id, type: d.type, version: d.version, notes: d.notes ?? null, documentId: d.documentId ?? null, recordedById: ctx.userId } });
  await audit(ctx, { action: "CONSENT_GRANTED", entity: "PatientConsent", entityId: c.id, patientId: id, details: { type: d.type } });
  return { id: c.id };
});
