import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { Templates, type Tpl } from "./Templates";

export const metadata = { title: "Shabllonet" };

export default async function Page() {
  const ctx = await requirePage("templates.manage");
  const { t, locale } = await getT();
  const [rows, deps] = await Promise.all([
    prisma.examTemplate.findMany({ where: { clinicId: ctx.clinicId }, orderBy: [{ isActive: "desc" }, { name: "asc" }], include: { _count: { select: { examinations: true } } } }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  return <Templates title={t("settings.templates")} departments={deps.map((d) => ({ id: d.id, name: locale === "en" ? d.nameEn : d.nameSq }))}
    rows={rows.map((r) => ({ id: r.id, name: r.name, description: r.description ?? "", departmentId: r.departmentId ?? "", isActive: r.isActive, defaults: (r.defaults ?? {}) as Record<string, string>, customFields: (r.customFields ?? []) as Tpl["customFields"], used: r._count.examinations }))} />;
}
