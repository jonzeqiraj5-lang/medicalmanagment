import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { assertRefs } from "@/lib/appointments";
import { audit } from "@/lib/audit";
import { day, optStr } from "@/lib/validators";

export const GET = route(["appointments.read"], async (_req, ctx) => {
  const items = await prisma.waitingListEntry.findMany({
    where: { clinicId: ctx.clinicId, status: "WAITING" },
    include: {
      patient: { select: { id: true, code: true, firstName: true, lastName: true, phone: true } },
      doctor: { select: { id: true, title: true, firstName: true, lastName: true } },
      department: { select: { id: true, nameSq: true, nameEn: true } },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
  });
  return { items };
});

const schema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().optional().nullable().transform((v) => v || null),
  departmentId: z.string().optional().nullable().transform((v) => v || null),
  preferredDate: day.optional().nullable().or(z.literal("")).transform((v) => (v ? new Date(v + "T00:00:00Z") : null)),
  priority: z.coerce.number().int().min(0).max(2).default(0),
  notes: optStr(1000),
});

export const POST = route(["appointments.write"], async (req, ctx) => {
  const d = await body(req, schema);
  await assertRefs(prisma, ctx.clinicId, { patientId: d.patientId, doctorId: d.doctorId ?? undefined, departmentId: d.departmentId });
  const e = await prisma.waitingListEntry.create({ data: { clinicId: ctx.clinicId, ...d } });
  await audit(ctx, { action: "CREATE", entity: "WaitingListEntry", entityId: e.id, patientId: d.patientId });
  return { id: e.id };
});
