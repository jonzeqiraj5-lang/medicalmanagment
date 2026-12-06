import { prisma } from "@/lib/db";
import { HttpError, type Ctx } from "@/lib/auth/context";
import { isPermission } from "@/lib/auth/permissions";

/** Role of self-registered accounts until an administrator approves them (no permissions). */
export const PENDING_ROLE_KEY = "PENDING";

/** Prevents privilege escalation: an actor can only grant permissions they hold themselves. */
export function assertGrantable(ctx: Ctx, permissions: string[]) {
  if (ctx.isSuperAdmin) return;
  const extra = permissions.filter((p) => !isPermission(p) || !ctx.can(p));
  if (extra.length) throw new HttpError(403, "settings.escalation", { permissions: extra });
}

export async function assertUserRefs(ctx: Ctx, roleId: string, departmentIds: string[]) {
  const role = await prisma.role.findFirst({ where: { id: roleId, clinicId: ctx.clinicId } });
  if (!role) throw new HttpError(400, "validation", { roleId: ["invalid"] });
  assertGrantable(ctx, role.permissions);
  if (departmentIds.length && (await prisma.department.count({ where: { id: { in: departmentIds }, clinicId: ctx.clinicId } })) !== departmentIds.length)
    throw new HttpError(400, "validation", { departmentIds: ["invalid"] });
  return role;
}

/** Loads a user of the current clinic that the actor may manage. */
export async function manageableUser(ctx: Ctx, id: string) {
  const u = await prisma.user.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { role: true } });
  if (!u) throw new HttpError(404, "not_found");
  if (u.isSuperAdmin && !ctx.isSuperAdmin) throw new HttpError(403, "forbidden");
  if (id !== ctx.userId) assertGrantable(ctx, u.role.permissions);
  return u;
}
