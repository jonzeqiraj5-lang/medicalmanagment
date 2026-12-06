import { prisma } from "@/lib/db";
import { route, body, qp } from "@/lib/api";
import { labTestSchema } from "@/lib/validators";
import { audit } from "@/lib/audit";

export const GET = route(["lab.read"], async (req, ctx) => {
  const all = qp(req, "all") === "1";
  const items = await prisma.labTest.findMany({
    where: { clinicId: ctx.clinicId, ...(all ? {} : { isActive: true }) },
    include: { ranges: { orderBy: [{ sex: "asc" }, { ageMinYears: "asc" }] } }, orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return { items };
});

export const POST = route(["lab.catalog"], async (req, ctx) => {
  const { ranges, ...d } = await body(req, labTestSchema);
  const t = await prisma.labTest.create({ data: { ...d, clinicId: ctx.clinicId, ranges: { create: ranges } } });
  await audit(ctx, { action: "CREATE", entity: "LabTest", entityId: t.id });
  return { id: t.id };
});
