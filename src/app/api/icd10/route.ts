import { prisma } from "@/lib/db";
import { route, qp } from "@/lib/api";

/** ICD-10 lookup by code prefix or name (Albanian/English). */
export const GET = route(["exams.read"], async (req) => {
  const q = (qp(req, "q") ?? "").trim().slice(0, 60);
  if (!q) return { items: [] };
  const items = await prisma.icd10Code.findMany({
    where: { OR: [{ code: { startsWith: q.toUpperCase() } }, { nameSq: { contains: q, mode: "insensitive" } }, { nameEn: { contains: q, mode: "insensitive" } }] },
    orderBy: { code: "asc" }, take: 20,
  });
  return { items };
});
