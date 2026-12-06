import { z } from "zod";
import { authenticator } from "otplib";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { decryptText } from "@/lib/crypto";
import { recordAttempt, failuresSince, consumeTotp } from "@/lib/auth/rateLimit";
import { audit } from "@/lib/audit";

authenticator.options = { window: 1 };

export const POST = route([], async (req, ctx) => {
  const { code } = await body(req, z.object({ code: z.string().regex(/^\d{6}$/) }));
  const key = `mfa-enroll:${ctx.userId}`;
  if ((await failuresSince(key)) >= 5) throw new HttpError(429, "auth.locked");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: ctx.userId } });
  const secret = decryptText(u.totpSecretEnc);
  if (!secret || !authenticator.verify({ token: code, secret }) || !(await consumeTotp(ctx.userId, code))) { await recordAttempt([key], false); throw new HttpError(400, "validation", { code: ["auth.invalidCode"] }); }
  await recordAttempt([key], true);
  await prisma.user.update({ where: { id: ctx.userId }, data: { totpEnabled: true } });
  await audit(ctx, { action: "UPDATE", entity: "User", entityId: ctx.userId, details: { mfa: "enabled" } });
  return { ok: true };
});
