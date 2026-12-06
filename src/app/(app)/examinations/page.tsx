import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { pageParams, examWhere } from "@/lib/queries";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, SearchBox, Pagination, Empty, Badge } from "@/components/ui";
import { Filters, ExportButtons } from "@/components/Filters";

export const metadata = { title: "Vizitat" };

export default async function ExamsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("exams.read");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const { page, size, skip } = pageParams(sp);
  const own = sp.mine === "1" && ctx.user.role.key === "DOCTOR" ? ctx.userId : undefined;
  const where = examWhere(ctx.clinicId, sp, own);
  const [rows, total, doctors, depts] = await Promise.all([
    prisma.examination.findMany({
      where, orderBy: { examinedAt: "desc" }, skip, take: size,
      include: { patient: { select: { firstName: true, lastName: true, code: true } }, doctor: { select: { title: true, lastName: true } }, department: { select: { nameSq: true, nameEn: true } }, diagnoses: { where: { isPrimary: true }, take: 1 } },
    }),
    prisma.examination.count({ where }),
    prisma.user.findMany({ where: { clinicId: ctx.clinicId, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  const cols = "lg:grid-cols-[140px_1.6fr_1.2fr_1.2fr_2fr_110px]";
  return (
    <div>
      <PageHeader title={t("exams.title")} actions={<>
        {ctx.can("reports.view") && <ExportButtons base="/api/export/examinations" />}
        {ctx.can("exams.write") && <Link href="/examinations/new" className="btn-primary"><FilePlus2 size={16} />{t("exams.new")}</Link>}
      </>} />
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <SearchBox placeholder={`${t("common.search")}: ${t("common.patient")}, ${t("exams.chiefComplaint")}, ${t("exams.diagnosis")}…`} />
        <Filters defs={[
          { key: "from", label: t("common.from"), type: "date" }, { key: "to", label: t("common.to"), type: "date" },
          { key: "doctorId", label: t("common.doctor"), type: "select", options: doctors.map((d) => ({ value: d.id, label: `${d.title ?? ""} ${d.firstName} ${d.lastName}` })) },
          { key: "departmentId", label: t("common.department"), type: "select", options: depts.map((d) => ({ value: d.id, label: locale === "en" ? d.nameEn : d.nameSq })) },
          { key: "status", label: t("common.status"), type: "select", options: ["DRAFT", "FINALIZED", "CANCELLED"].map((s) => ({ value: s, label: t(`exams.status.${s}`) })) },
          { key: "icd", label: "ICD-10", type: "text" },
        ]} />
      </div>
      {rows.length === 0 ? <Empty /> : (
        <div className="rows">
          <div className={`rows-head ${cols}`}><span>{t("common.date")}</span><span>{t("common.patient")}</span><span>{t("common.doctor")}</span><span>{t("common.department")}</span><span>{t("exams.diagnosis")}</span><span>{t("common.status")}</span></div>
          {rows.map((e) => (
            <Link key={e.id} href={`/examinations/${e.id}`} className={`row-card ${cols}`}>
              <span className="text-sm">{fmtDateTime(e.examinedAt)}</span>
              <span className="font-medium text-ink-strong">{e.patient.firstName} {e.patient.lastName} <span className="text-xs text-ink-muted">· {e.patient.code}</span></span>
              <span className="text-sm">{e.doctor.title} {e.doctor.lastName}</span>
              <span className="text-sm">{e.department ? (locale === "en" ? e.department.nameEn : e.department.nameSq) : "—"}</span>
              <span className="truncate text-sm">{e.diagnoses[0] ? `${e.diagnoses[0].icdCode ?? ""} ${e.diagnoses[0].description}` : e.chiefComplaint ?? "—"}</span>
              <span><Badge value={e.status} label={t(`exams.status.${e.status}`)} /></span>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} />
    </div>
  );
}
