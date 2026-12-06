import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { audit, revision } from "@/lib/audit";
import { templateSchema } from "@/lib/validators";

export const PUT = route<{ id: string }>(["templates.manage"], async (req, ctx, { id }) => {
  const before = (await prisma.examTemplate.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  const d = await body(req, templateSchema);
  const after = await prisma.examTemplate.update({ where: { id }, data: d });
  await revision(ctx, "ExamTemplate", id, before, after);
  await audit(ctx, { action: "UPDATE", entity: "ExamTemplate", entityId: id });
  return { ok: true };
});

/** Templates in use are deactivated rather than deleted. */
export const DELETE = route<{ id: string }>(["templates.manage"], async (_req, ctx, { id }) => {
  (await prisma.examTemplate.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  const used = await prisma.examination.count({ where: { templateId: id } });
  if (used) await prisma.examTemplate.update({ where: { id }, data: { isActive: false } });
  else await prisma.examTemplate.delete({ where: { id } });
  await audit(ctx, { action: used ? "DEACTIVATE" : "DELETE", entity: "ExamTemplate", entityId: id });
  return { ok: true };
});
