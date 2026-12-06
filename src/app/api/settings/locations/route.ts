import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { locationSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

export const POST = route(["admin.settings"], async (req, ctx) => {
  const d = await body(req, locationSchema);
  const l = await prisma.location.create({ data: { ...d, clinicId: ctx.clinicId } });
  await audit(ctx, { action: "CREATE", entity: "Location", entityId: l.id });
  return { id: l.id };
});
