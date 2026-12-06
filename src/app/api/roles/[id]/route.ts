import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { roleSchema } from "@/lib/adminSchemas";
import { assertGrantable } from "@/lib/users";
import { audit } from "@/lib/audit";

async function customRole(clinicId: string, id: string) {
  const r = (await prisma.role.findFirst({ where: { id, clinicId } })) ?? notFound();
  if (r.isSystem) throw new HttpError(409, "settings.systemRoleLocked");
  return r;
}

export const PUT = route<{ id: string }>(["admin.roles"], async (req, ctx, { id }) => {
  const r = await customRole(ctx.clinicId, id);
  const d = await body(req, roleSchema);
  assertGrantable(ctx, [...d.permissions, ...r.permissions]);
  if (ctx.user.roleId === id && !d.permissions.includes("admin.roles")) throw new HttpError(409, "settings.selfLock");
  await prisma.role.update({ where: { id }, data: d });
  await audit(ctx, { action: "UPDATE", entity: "Role", entityId: id, details: { added: d.permissions.filter((p) => !r.permissions.includes(p)), removed: r.permissions.filter((p) => !(d.permissions as string[]).includes(p)) } });
  return { ok: true };
});

export const DELETE = route<{ id: string }>(["admin.roles"], async (_req, ctx, { id }) => {
  await customRole(ctx.clinicId, id);
  if (await prisma.user.count({ where: { roleId: id } })) throw new HttpError(409, "settings.roleInUse");
  await prisma.role.delete({ where: { id } });
  await audit(ctx, { action: "DELETE", entity: "Role", entityId: id });
  return { ok: true };
});
