import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { audit } from "@/lib/audit";
import { anonymizePatient } from "@/lib/privacy";

/** GDPR-oriented erasure: removes identifying data; clinical/financial rows stay for legal retention. */
export const POST = route<{ id: string }>(["patients.delete"], async (_req, ctx, { id }) => {
  const p = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId }, select: { id: true } });
  if (!p) notFound();
  await anonymizePatient(id);
  await audit(ctx, { action: "ANONYMIZE", entity: "Patient", entityId: id, patientId: id });
  return { ok: true };
});
