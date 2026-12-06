import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { audit } from "@/lib/audit";

/** Physician approval. The prescribing physician must explicitly attest that they reviewed and
 *  authorize the prescription; nothing is ever finalized automatically. */
export const POST = route<{ id: string }>(["prescriptions.finalize"], async (req, ctx, { id }) => {
  const { attest } = await body(req, z.object({ attest: z.literal(true) }));
  const r = (await prisma.prescription.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { _count: { select: { items: true } } } })) ?? notFound();
  if (r.status !== "DRAFT") throw new HttpError(409, "rx.locked");
  if (ctx.user.role.key !== "DOCTOR" || r.doctorId !== ctx.userId) throw new HttpError(403, "rx.onlyPhysician");
  if (!r._count.items) throw new HttpError(400, "rx.noItems");
  await prisma.prescription.update({ where: { id }, data: { status: "FINALIZED", finalizedAt: new Date() } });
  await audit(ctx, { action: "FINALIZE", entity: "Prescription", entityId: id, patientId: r.patientId, details: { attest } });
  return { ok: true };
});
