import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { locationSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

export const PUT = route<{ id: string }>(["admin.settings"], async (req, ctx, { id }) => {
  (await prisma.location.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  const d = await body(req, locationSchema);
  await prisma.location.update({ where: { id }, data: d });
  await audit(ctx, { action: "UPDATE", entity: "Location", entityId: id });
  return { ok: true };
});
