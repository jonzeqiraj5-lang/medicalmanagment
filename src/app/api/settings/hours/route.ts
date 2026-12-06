import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { hoursSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

/** Replaces the weekly opening hours of the clinic (or of one location). */
export const PUT = route(["admin.settings"], async (req, ctx) => {
  const d = await body(req, hoursSchema);
  const locationId = d.locationId || null;
  if (locationId) (await prisma.location.findFirst({ where: { id: locationId, clinicId: ctx.clinicId } })) ?? notFound();
  await prisma.$transaction([
    prisma.workingHours.deleteMany({ where: { clinicId: ctx.clinicId, locationId } }),
    prisma.workingHours.createMany({ data: d.days.map((x) => ({ ...x, clinicId: ctx.clinicId, locationId })) }),
  ]);
  await audit(ctx, { action: "UPDATE", entity: "WorkingHours", entityId: locationId ?? ctx.clinicId });
  return { ok: true };
});
