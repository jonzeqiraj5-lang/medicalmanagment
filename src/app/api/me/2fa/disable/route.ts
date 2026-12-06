import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { verifyPassword } from "@/lib/auth/password";
import { audit } from "@/lib/audit";

export const POST = route([], async (req, ctx) => {
  const { password } = await body(req, z.object({ password: z.string().min(1).max(200) }));
  if (ctx.clinic.require2fa) throw new HttpError(409, "auth.mfaPolicy");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: ctx.userId } });
  if (!(await verifyPassword(u.passwordHash, password))) throw new HttpError(400, "validation", { password: ["auth.wrongPassword"] });
  await prisma.user.update({ where: { id: ctx.userId }, data: { totpEnabled: false, totpSecretEnc: null } });
  await audit(ctx, { action: "UPDATE", entity: "User", entityId: ctx.userId, details: { mfa: "disabled" } });
  return { ok: true };
});
