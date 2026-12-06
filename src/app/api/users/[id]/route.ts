import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { userSchema } from "@/lib/adminSchemas";
import { hashPassword, passwordPolicyError } from "@/lib/auth/password";
import { assertUserRefs, manageableUser, PENDING_ROLE_KEY } from "@/lib/users";
import { audit } from "@/lib/audit";

export const PUT = route<{ id: string }>(["admin.users"], async (req, ctx, { id }) => {
  const u = await manageableUser(ctx, id);
  const d = await body(req, userSchema);
  const role = await assertUserRefs(ctx, d.roleId, d.departmentIds);
  if (id === ctx.userId && (role.id !== u.roleId || !d.isActive)) throw new HttpError(409, "settings.selfLock");
  if (d.isActive && role.key === PENDING_ROLE_KEY) throw new HttpError(409, "settings.chooseRoleFirst");
  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: {
        roleId: role.id, username: d.username, email: d.email, firstName: d.firstName, lastName: d.lastName, title: d.title, phone: d.phone,
        licenseNumber: d.licenseNumber, specialty: d.specialty, color: d.color, locale: d.locale, isActive: d.isActive,
        departments: { set: d.departmentIds.map((x) => ({ id: x })) },
      },
    }),
    prisma.doctorSchedule.deleteMany({ where: { userId: id } }),
    prisma.doctorSchedule.createMany({ data: d.schedule.map((s) => ({ ...s, userId: id })) }),
    ...(d.isActive ? [] : [prisma.session.deleteMany({ where: { userId: id } })]),
  ]);
  await audit(ctx, { action: "UPDATE", entity: "User", entityId: id, details: { role: role.key, roleChanged: role.id !== u.roleId, active: d.isActive } });
  return { ok: true };
});

const patch = z.discriminatedUnion("action", [
  z.object({ action: z.literal("resetPassword"), password: z.string().max(200) }),
  z.object({ action: z.literal("reset2fa") }),
  z.object({ action: z.literal("unlock") }),
  z.object({ action: z.literal("setActive"), isActive: z.boolean() }),
]);

export const PATCH = route<{ id: string }>(["admin.users"], async (req, ctx, { id }) => {
  const u = await manageableUser(ctx, id);
  const d = await body(req, patch);
  if (d.action === "resetPassword") {
    const err = passwordPolicyError(d.password);
    if (err) throw new HttpError(400, "validation", { password: [err] });
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(d.password), passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null } }),
      prisma.session.deleteMany({ where: { userId: id } }), // sign out everywhere
    ]);
  } else if (d.action === "reset2fa") {
    await prisma.user.update({ where: { id }, data: { totpEnabled: false, totpSecretEnc: null } });
  } else if (d.action === "unlock") {
    await prisma.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null } });
  } else {
    if (id === ctx.userId) throw new HttpError(409, "settings.selfLock");
    if (d.isActive && u.role.key === PENDING_ROLE_KEY) throw new HttpError(409, "settings.chooseRoleFirst");
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { isActive: d.isActive } }),
      ...(d.isActive ? [] : [prisma.session.deleteMany({ where: { userId: id } })]),
    ]);
  }
  await audit(ctx, { action: "UPDATE", entity: "User", entityId: id, details: { action: d.action, ...(d.action === "setActive" ? { isActive: d.isActive } : {}) } });
  return { ok: true };
});
