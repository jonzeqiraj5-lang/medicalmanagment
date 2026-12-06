import { prisma } from "@/lib/db";
import { route } from "@/lib/api";
import { runRetention } from "@/lib/privacy";
import { audit } from "@/lib/audit";

export const POST = route(["admin.settings"], async (_req, ctx) => {
  const c = await prisma.clinic.findUniqueOrThrow({ where: { id: ctx.clinicId } });
  const n = await runRetention(ctx.clinicId, c.retentionYears);
  await audit(ctx, { action: "RETENTION", entity: "Clinic", entityId: ctx.clinicId, details: { anonymized: n, years: c.retentionYears } });
  return { anonymized: n };
});
