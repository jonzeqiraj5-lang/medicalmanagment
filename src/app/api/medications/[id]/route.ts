import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { audit } from "@/lib/audit";

/** Activate/deactivate a clinic-added medication (the shared catalog is read-only here). */
export const PATCH = route<{ id: string }>(["admin.settings"], async (req, ctx, { id }) => {
  (await prisma.medication.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  const { isActive } = await body(req, z.object({ isActive: z.boolean() }));
  await prisma.medication.update({ where: { id }, data: { isActive } });
  await audit(ctx, { action: "UPDATE", entity: "Medication", entityId: id, details: { isActive } });
  return { ok: true };
});
