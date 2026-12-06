import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { serviceSchema } from "@/lib/adminSchemas";
import { dec } from "@/lib/finance";
import { audit } from "@/lib/audit";

export const POST = route(["admin.services"], async (req, ctx) => {
  const d = await body(req, serviceSchema);
  if (d.departmentId) (await prisma.department.findFirst({ where: { id: d.departmentId, clinicId: ctx.clinicId } })) ?? notFound();
  const s = await prisma.service.create({ data: { ...d, code: d.code.toUpperCase(), price: dec(d.price), departmentId: d.departmentId || null, clinicId: ctx.clinicId } });
  await audit(ctx, { action: "CREATE", entity: "Service", entityId: s.id, details: { code: s.code, price: d.price } });
  return { id: s.id };
});
