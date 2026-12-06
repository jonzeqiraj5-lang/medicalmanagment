import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { labTestSchema } from "@/lib/validators";
import { audit, revision } from "@/lib/audit";

export const PUT = route<{ id: string }>(["lab.catalog"], async (req, ctx, { id }) => {
  const before = (await prisma.labTest.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { ranges: true } })) ?? notFound();
  const { ranges, ...d } = await body(req, labTestSchema);
  const after = await prisma.$transaction(async (tx) => {
    await tx.labReferenceRange.deleteMany({ where: { labTestId: id } });
    return tx.labTest.update({ where: { id }, data: { ...d, ranges: { create: ranges } }, include: { ranges: true } });
  });
  await revision(ctx, "LabTest", id, before, after);
  await audit(ctx, { action: "UPDATE", entity: "LabTest", entityId: id });
  return { ok: true };
});
