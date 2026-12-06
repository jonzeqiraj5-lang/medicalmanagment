import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { roleSchema } from "@/lib/adminSchemas";
import { assertGrantable } from "@/lib/users";
import { randomToken } from "@/lib/crypto";
import { audit } from "@/lib/audit";

export const POST = route(["admin.roles"], async (req, ctx) => {
  const d = await body(req, roleSchema);
  assertGrantable(ctx, d.permissions);
  const r = await prisma.role.create({ data: { clinicId: ctx.clinicId, key: `CUSTOM_${randomToken(6).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`, nameSq: d.nameSq, nameEn: d.nameEn, permissions: d.permissions, isSystem: false } });
  await audit(ctx, { action: "CREATE", entity: "Role", entityId: r.id, details: { permissions: d.permissions } });
  return { id: r.id };
});
