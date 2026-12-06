import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { passwordChangeSchema } from "@/lib/adminSchemas";
import { hashPassword, verifyPassword, passwordPolicyError } from "@/lib/auth/password";
import { readSessionToken } from "@/lib/auth/session";
import { recordAttempt, failuresSince } from "@/lib/auth/rateLimit";
import { sha256 } from "@/lib/crypto";
import { audit } from "@/lib/audit";

export const POST = route([], async (req, ctx) => {
  const d = await body(req, passwordChangeSchema);
  const key = `pwchange:${ctx.userId}`;
  if ((await failuresSince(key)) >= 5) throw new HttpError(429, "auth.locked");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: ctx.userId } });
  if (!(await verifyPassword(u.passwordHash, d.current))) { await recordAttempt([key], false); throw new HttpError(400, "validation", { current: ["auth.wrongPassword"] }); }
  const err = passwordPolicyError(d.next) ?? (d.next === d.current ? "auth.pwSame" : null);
  if (err) throw new HttpError(400, "validation", { next: [err] });
  const token = await readSessionToken();
  await prisma.$transaction([
    prisma.user.update({ where: { id: ctx.userId }, data: { passwordHash: await hashPassword(d.next), passwordChangedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId: ctx.userId, NOT: { id: token ? sha256(token) : "" } } }), // sign out other devices
  ]);
  await recordAttempt([key], true);
  await audit(ctx, { action: "UPDATE", entity: "User", entityId: ctx.userId, details: { passwordChanged: true } });
  return { ok: true };
});
