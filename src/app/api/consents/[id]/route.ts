import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { audit } from "@/lib/audit";

/** Revokes a consent (kept for the record with a revocation timestamp). */
export const DELETE = route<{ id: string }>(["patients.write"], async (_req, ctx, { id }) => {
  const c = await prisma.patientConsent.findFirst({ where: { id, patient: { clinicId: ctx.clinicId } } });
  if (!c) notFound();
  await prisma.patientConsent.update({ where: { id }, data: { revokedAt: new Date(), granted: false } });
  await audit(ctx, { action: "CONSENT_REVOKED", entity: "PatientConsent", entityId: id, patientId: c.patientId, details: { type: c.type } });
  return { ok: true };
});
