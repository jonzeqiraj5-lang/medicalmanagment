import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { departmentSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

export const GET = route([], async (_req, ctx) => prisma.department.findMany({ where: { clinicId: ctx.clinicId }, orderBy: { nameSq: "asc" } }));

export const POST = route(["admin.departments"], async (req, ctx) => {
  const d = await body(req, departmentSchema);
  const dep = await prisma.department.create({ data: { ...d, code: d.code.toUpperCase(), clinicId: ctx.clinicId } });
  await audit(ctx, { action: "CREATE", entity: "Department", entityId: dep.id, details: { code: dep.code } });
  return { id: dep.id };
});
