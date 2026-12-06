import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { clinicSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

export const PUT = route(["admin.settings"], async (req, ctx) => {
  const d = await body(req, clinicSchema);
  const before = await prisma.clinic.findUniqueOrThrow({ where: { id: ctx.clinicId } });
  await prisma.clinic.update({ where: { id: ctx.clinicId }, data: { ...d, invoicePrefix: d.invoicePrefix.toUpperCase(), vatRate: d.vatRate } });
  const changed = Object.keys(d).filter((k) => String((before as Record<string, unknown>)[k] ?? "") !== String((d as Record<string, unknown>)[k] ?? ""));
  await audit(ctx, { action: "UPDATE", entity: "Clinic", entityId: ctx.clinicId, details: { changed } });
  return { ok: true };
});
