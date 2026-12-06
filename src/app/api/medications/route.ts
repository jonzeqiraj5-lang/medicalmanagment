import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, qp } from "@/lib/api";
import { audit } from "@/lib/audit";

/** Medication database search (generic or brand name); global catalog + clinic additions. */
export const GET = route(["prescriptions.read"], async (req, ctx) => {
  const q = (qp(req, "q") ?? "").trim().slice(0, 60);
  const all = qp(req, "all") === "1";
  const items = await prisma.medication.findMany({
    where: {
      OR: [{ clinicId: null }, { clinicId: ctx.clinicId }],
      ...(all ? {} : { isActive: true }),
      ...(q ? { AND: [{ OR: [{ genericName: { contains: q, mode: "insensitive" } }, { brandName: { contains: q, mode: "insensitive" } }, { atcCode: { startsWith: q.toUpperCase() } }] }] } : {}),
    },
    orderBy: [{ genericName: "asc" }, { strength: "asc" }], take: all ? 500 : 20,
  });
  return { items };
});

const medSchema = z.object({
  genericName: z.string().trim().min(1).max(120), brandName: z.string().trim().max(120).optional().nullable(),
  form: z.string().trim().min(1).max(60), strength: z.string().trim().min(1).max(60),
  route: z.enum(["oral", "iv", "im", "sc", "topical", "inhal", "rectal", "ophth", "nasal", "sl"]), atcCode: z.string().trim().max(10).optional().nullable(),
});

/** Clinic-specific medication additions. */
export const POST = route(["admin.settings"], async (req, ctx) => {
  const d = await body(req, medSchema);
  const m = await prisma.medication.create({ data: { ...d, brandName: d.brandName || null, atcCode: d.atcCode || null, clinicId: ctx.clinicId } });
  await audit(ctx, { action: "CREATE", entity: "Medication", entityId: m.id });
  return { id: m.id };
});
