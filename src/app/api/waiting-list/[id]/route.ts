import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { audit } from "@/lib/audit";

export const DELETE = route<{ id: string }>(["appointments.write"], async (_req, ctx, { id }) => {
  const e = (await prisma.waitingListEntry.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  await prisma.waitingListEntry.update({ where: { id }, data: { status: "REMOVED" } });
  await audit(ctx, { action: "DELETE", entity: "WaitingListEntry", entityId: id, patientId: e.patientId });
  return { ok: true };
});
