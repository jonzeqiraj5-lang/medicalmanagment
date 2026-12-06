import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/auth/context";
import { templateSchema } from "@/lib/validators";

export const GET = route(["exams.read"], async (_req, ctx) => ({
  items: await prisma.examTemplate.findMany({ where: { clinicId: ctx.clinicId }, orderBy: { name: "asc" }, include: { department: { select: { nameSq: true, nameEn: true } } } }),
}));

export const POST = route(["templates.manage"], async (req, ctx) => {
  const d = await body(req, templateSchema);
  if (d.departmentId && !(await prisma.department.findFirst({ where: { id: d.departmentId, clinicId: ctx.clinicId } }))) throw new HttpError(400, "validation", { departmentId: ["invalid"] });
  const t = await prisma.examTemplate.create({ data: { ...d, clinicId: ctx.clinicId, createdById: ctx.userId } });
  await audit(ctx, { action: "CREATE", entity: "ExamTemplate", entityId: t.id });
  return { id: t.id };
});
