import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { docTemplateSchema } from "@/lib/adminSchemas";
import { audit } from "@/lib/audit";

/** Upserts the template for (type, department). departmentId null = clinic-wide default. */
export const PUT = route(["admin.doctemplates"], async (req, ctx) => {
  const d = await body(req, docTemplateSchema);
  const departmentId = d.departmentId || null;
  if (departmentId) (await prisma.department.findFirst({ where: { id: departmentId, clinicId: ctx.clinicId } })) ?? notFound();
  const existing = await prisma.documentTemplate.findFirst({ where: { clinicId: ctx.clinicId, type: d.type, departmentId } });
  const data = { ...d, departmentId };
  const t = existing ? await prisma.documentTemplate.update({ where: { id: existing.id }, data }) : await prisma.documentTemplate.create({ data: { ...data, clinicId: ctx.clinicId } });
  await audit(ctx, { action: existing ? "UPDATE" : "CREATE", entity: "DocumentTemplate", entityId: t.id, details: { type: d.type } });
  return { id: t.id };
});
