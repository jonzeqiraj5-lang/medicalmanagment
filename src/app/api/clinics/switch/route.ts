import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { readSessionToken } from "@/lib/auth/session";
import { sha256 } from "@/lib/crypto";
import { audit } from "@/lib/audit";

/** Super administrator only: change the clinic the current session works in. */
export const POST = route([], async (req, ctx) => {
  if (!ctx.isSuperAdmin) throw new HttpError(403, "forbidden");
  const { clinicId } = await body(req, z.object({ clinicId: z.string().min(1) }));
  (await prisma.clinic.findUnique({ where: { id: clinicId } })) ?? notFound();
  const token = await readSessionToken();
  await prisma.session.update({ where: { id: sha256(token ?? "") }, data: { clinicId } });
  await audit({ ...ctx, clinicId }, { action: "SWITCH_CLINIC", entity: "Clinic", entityId: clinicId, details: { from: ctx.clinicId } });
  return { ok: true };
});
