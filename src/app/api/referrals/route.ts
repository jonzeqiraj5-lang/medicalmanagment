import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { nextDocNumber } from "@/lib/numbering";
import { audit } from "@/lib/audit";

const schema = z.object({
  patientId: z.string(), doctorId: z.string().optional(),
  toSpecialty: z.string().trim().min(1).max(120), toInstitution: z.string().trim().max(200).optional(),
  urgency: z.enum(["ROUTINE", "URGENT", "EMERGENCY"]).default("ROUTINE"),
  reason: z.string().trim().min(1).max(3000), clinicalSummary: z.string().trim().max(5000).optional(),
});

export const POST = route(["documents.issue"], async (req, ctx) => {
  const d = await body(req, schema);
  const patient = await prisma.patient.findFirst({ where: { id: d.patientId, clinicId: ctx.clinicId }, select: { id: true } });
  if (!patient) notFound();
  const doctorId = ctx.user.role.key === "DOCTOR" ? ctx.userId : d.doctorId;
  const doc = doctorId ? await prisma.user.findFirst({ where: { id: doctorId, clinicId: ctx.clinicId, role: { key: "DOCTOR" } } }) : null;
  if (!doc) throw new HttpError(400, "validation", { doctorId: ["required"] });
  const r = await prisma.$transaction(async (tx) => tx.referral.create({
    data: {
      clinicId: ctx.clinicId, number: await nextDocNumber(tx, ctx.clinicId, "REF"), patientId: d.patientId, doctorId: doc.id,
      toSpecialty: d.toSpecialty, toInstitution: d.toInstitution || null, urgency: d.urgency, reason: d.reason, clinicalSummary: d.clinicalSummary || null,
    },
  }));
  await audit(ctx, { action: "CREATE", entity: "Referral", entityId: r.id, patientId: d.patientId });
  return { id: r.id };
});
