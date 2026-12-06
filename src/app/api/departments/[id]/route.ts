import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { departmentSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

// Departments are never hard-deleted (history references them); deactivate instead.
export const PUT = route<{ id: string }>(["admin.departments"], async (req, ctx, { id }) => {
  (await prisma.department.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  const d = await body(req, departmentSchema);
  await prisma.department.update({ where: { id }, data: { ...d, code: d.code.toUpperCase() } });
  await audit(ctx, { action: "UPDATE", entity: "Department", entityId: id });
  return { ok: true };
});
