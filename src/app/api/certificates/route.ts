import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { nextDocNumber } from "@/lib/numbering";
import { audit } from "@/lib/audit";
import { day } from "@/lib/validators";

const schema = z.object({
  patientId: z.string(), doctorId: z.string().optional(),
  type: z.enum(["SICK_LEAVE", "FITNESS", "GENERAL"]),
  fromDate: day.optional().or(z.literal("")), toDate: day.optional().or(z.literal("")),
  diagnosis: z.string().trim().max(300).optional(), body: z.string().trim().min(1).max(4000),
});

export const POST = route(["documents.issue"], async (req, ctx) => {
  const d = await body(req, schema);
  const patient = await prisma.patient.findFirst({ where: { id: d.patientId, clinicId: ctx.clinicId }, select: { id: true } });
  if (!patient) notFound();
  // Certificates are signed by a physician: doctors issue their own; staff must name a clinic doctor.
  const doctorId = ctx.user.role.key === "DOCTOR" ? ctx.userId : d.doctorId;
  const doc = doctorId ? await prisma.user.findFirst({ where: { id: doctorId, clinicId: ctx.clinicId, role: { key: "DOCTOR" } } }) : null;
  if (!doc) throw new HttpError(400, "validation", { doctorId: ["required"] });
  const cert = await prisma.$transaction(async (tx) => tx.medicalCertificate.create({
    data: {
      clinicId: ctx.clinicId, number: await nextDocNumber(tx, ctx.clinicId, "CERT"), patientId: d.patientId, doctorId: doc.id, type: d.type,
      fromDate: d.fromDate ? new Date(d.fromDate + "T00:00:00Z") : null, toDate: d.toDate ? new Date(d.toDate + "T00:00:00Z") : null,
      diagnosis: d.diagnosis || null, body: d.body,
    },
  }));
  await audit(ctx, { action: "CREATE", entity: "MedicalCertificate", entityId: cert.id, patientId: d.patientId });
  return { id: cert.id };
});
