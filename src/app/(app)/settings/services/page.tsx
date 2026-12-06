import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { Services } from "./Services";

export const metadata = { title: "Shërbimet" };

export default async function Page() {
  const ctx = await requirePage("admin.services");
  const { t, locale } = await getT();
  const [rows, deps] = await Promise.all([
    prisma.service.findMany({ where: { clinicId: ctx.clinicId }, orderBy: [{ isActive: "desc" }, { code: "asc" }] }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  return <Services title={t("settings.services")} departments={deps.map((d) => ({ id: d.id, name: locale === "en" ? d.nameEn : d.nameSq }))}
    rows={rows.map((s) => ({ id: s.id, code: s.code, name: s.name, category: s.category, price: s.price.toFixed(2), durationMin: s.durationMin, departmentId: s.departmentId ?? "", isActive: s.isActive }))} />;
}
