import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { DOC_TYPES } from "@/lib/adminSchemas";
import { DocTemplates } from "./DocTemplates";

export const metadata = { title: "Shabllonet e dokumenteve" };

export default async function Page() {
  const ctx = await requirePage("admin.doctemplates");
  const { t, locale } = await getT();
  const [rows, deps] = await Promise.all([
    prisma.documentTemplate.findMany({ where: { clinicId: ctx.clinicId } }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  return <DocTemplates title={t("settings.docTemplates")} types={[...DOC_TYPES]} departments={deps.map((d) => ({ id: d.id, name: locale === "en" ? d.nameEn : d.nameSq }))}
    rows={rows.map((r) => ({ type: r.type, departmentId: r.departmentId ?? "", title: r.title, headerText: r.headerText ?? "", introText: r.introText ?? "", footerText: r.footerText ?? "", signatureLabel: r.signatureLabel, showLogo: r.showLogo, showSignature: r.showSignature, accentColor: r.accentColor }))} />;
}
