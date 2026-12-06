import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { userSchema } from "@/lib/adminSchemas";
import { hashPassword, passwordPolicyError } from "@/lib/auth/password";
import { assertUserRefs } from "@/lib/users";
import { audit } from "@/lib/audit";

export const POST = route(["admin.users"], async (req, ctx) => {
  const d = await body(req, userSchema);
  const pwErr = passwordPolicyError(d.password ?? "");
  if (pwErr) throw new HttpError(400, "validation", { password: [pwErr] });
  const role = await assertUserRefs(ctx, d.roleId, d.departmentIds);
  const u = await prisma.user.create({
    data: {
      clinicId: ctx.clinicId, roleId: role.id, username: d.username, email: d.email, passwordHash: await hashPassword(d.password!),
      firstName: d.firstName, lastName: d.lastName, title: d.title, phone: d.phone, licenseNumber: d.licenseNumber, specialty: d.specialty,
      color: d.color, locale: d.locale, isActive: d.isActive,
      departments: { connect: d.departmentIds.map((id) => ({ id })) },
      schedules: { create: d.schedule },
    },
  });
  await audit(ctx, { action: "CREATE", entity: "User", entityId: u.id, details: { username: u.username, role: role.key } });
  return { id: u.id };
});
