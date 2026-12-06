import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { Medications } from "./Medications";

export const metadata = { title: "Medikamentet" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("admin.settings");
  const { t } = await getT();
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const rows = await prisma.medication.findMany({
    where: { OR: [{ clinicId: null }, { clinicId: ctx.clinicId }], ...(q ? { AND: [{ OR: [{ genericName: { contains: q, mode: "insensitive" } }, { brandName: { contains: q, mode: "insensitive" } }, { atcCode: { startsWith: q.toUpperCase() } }] }] } : {}) },
    orderBy: [{ genericName: "asc" }, { strength: "asc" }], take: 300,
  });
  return <Medications title={t("settings.medications")} q={q} rows={rows.map((m) => ({ id: m.id, genericName: m.genericName, brandName: m.brandName ?? "", form: m.form, strength: m.strength, route: m.route, atcCode: m.atcCode ?? "", isActive: m.isActive, own: m.clinicId === ctx.clinicId }))} />;
}
