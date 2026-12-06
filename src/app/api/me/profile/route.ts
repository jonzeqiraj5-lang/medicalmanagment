import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { optStr } from "@/lib/validators";
import { audit } from "@/lib/audit";

export const PUT = route([], async (req, ctx) => {
  const d = await body(req, z.object({ phone: optStr(40), email: z.string().trim().email().max(120).optional().nullable().or(z.literal("")).transform((v) => v || null) }));
  await prisma.user.update({ where: { id: ctx.userId }, data: d });
  await audit(ctx, { action: "UPDATE", entity: "User", entityId: ctx.userId, details: { profile: true } });
  return { ok: true };
});
