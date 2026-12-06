import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { Catalog } from "./Catalog";

export const metadata = { title: "Katalogu i analizave" };

export default async function CatalogPage() {
  const ctx = await requirePage("lab.read");
  const { t, locale } = await getT();
  const [tests, depts] = await Promise.all([
    prisma.labTest.findMany({ where: { clinicId: ctx.clinicId }, include: { ranges: { orderBy: [{ sex: "asc" }, { ageMinYears: "asc" }] } }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  const s = (v: unknown) => (v == null ? "" : String(v));
  return (
    <div>
      <PageHeader title={t("lab.catalog")} subtitle={t("lab.demoNote")} />
      <Catalog canEdit={ctx.can("lab.catalog")} departments={depts.map((d) => ({ id: d.id, name: locale === "en" ? d.nameEn : d.nameSq }))}
        tests={tests.map((x) => ({
          id: x.id, code: x.code, name: x.name, category: x.category, unit: s(x.unit), sampleType: x.sampleType, price: x.price.toString(), departmentId: s(x.departmentId), isActive: x.isActive,
          ranges: x.ranges.map((r) => ({ sex: s(r.sex), ageMinYears: s(r.ageMinYears), ageMaxYears: s(r.ageMaxYears), low: s(r.low), high: s(r.high), criticalLow: s(r.criticalLow), criticalHigh: s(r.criticalHigh), text: s(r.text) })),
        }))} />
    </div>
  );
}
