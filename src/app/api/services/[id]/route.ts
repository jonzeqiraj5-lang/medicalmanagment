import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { serviceSchema } from "@/lib/adminSchemas";
import { dec } from "@/lib/finance";
import { audit } from "@/lib/audit";

// Price changes apply to new invoices only; issued invoices keep their stored line prices.
export const PUT = route<{ id: string }>(["admin.services"], async (req, ctx, { id }) => {
  const before = (await prisma.service.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  const d = await body(req, serviceSchema);
  if (d.departmentId) (await prisma.department.findFirst({ where: { id: d.departmentId, clinicId: ctx.clinicId } })) ?? notFound();
  await prisma.service.update({ where: { id }, data: { ...d, code: d.code.toUpperCase(), price: dec(d.price), departmentId: d.departmentId || null } });
  await audit(ctx, { action: "UPDATE", entity: "Service", entityId: id, details: before.price.toString() !== dec(d.price).toString() ? { priceFrom: before.price.toString(), priceTo: d.price } : undefined });
  return { ok: true };
});
