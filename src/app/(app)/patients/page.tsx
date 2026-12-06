import Link from "next/link";
import { UserPlus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { patientWhere, pageParams, type PatientFilters } from "@/lib/queries";
import { fmtDay, fmtDate, ageYears } from "@/lib/format";
import { PageHeader, SearchBox, Pagination, Empty, Badge } from "@/components/ui";
import { Filters, ExportButtons } from "@/components/Filters";

export const metadata = { title: "Pacientët" };

export default async function PatientsPage({ searchParams }: { searchParams: Promise<PatientFilters & { page?: string }> }) {
  const ctx = await requirePage("patients.read");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const { page, size, skip } = pageParams(sp);
  const where = patientWhere(ctx.clinicId, sp);
  const [rows, total, depts] = await Promise.all([
    prisma.patient.findMany({ where, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], skip, take: size, include: { _count: { select: { examinations: true } } } }),
    prisma.patient.count({ where }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  const g = (x: string | null) => (x === "M" ? t("patients.male") : x === "F" ? t("patients.female") : x === "O" ? t("patients.other") : "—");
  const cols = "lg:grid-cols-[110px_2fr_1.2fr_0.8fr_1.4fr_1fr_0.7fr]";

  return (
    <div>
      <PageHeader
        title={t("patients.title")}
        actions={<>
          {ctx.can("patients.export") && <ExportButtons base="/api/export/patients" />}
          {ctx.can("patients.write") && <Link href="/patients/new" className="btn-primary"><UserPlus size={16} />{t("patients.new")}</Link>}
        </>}
      />
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <SearchBox placeholder={t("patients.searchPlaceholder")} />
        <Filters defs={[
          { key: "gender", label: t("patients.filters.gender"), type: "select", options: [{ value: "F", label: t("patients.female") }, { value: "M", label: t("patients.male") }, { value: "O", label: t("patients.other") }] },
          { key: "ageFrom", label: t("patients.filters.ageFrom"), type: "number" },
          { key: "ageTo", label: t("patients.filters.ageTo"), type: "number" },
          { key: "departmentId", label: t("patients.filters.department"), type: "select", options: depts.map((d) => ({ value: d.id, label: locale === "en" ? d.nameEn : d.nameSq })) },
          { key: "status", label: t("patients.filters.status"), type: "select", options: [{ value: "inactive", label: t("common.inactive") }, { value: "all", label: t("common.all") }] },
          { key: "registeredFrom", label: t("patients.filters.registeredFrom"), type: "date" },
        ]} />
      </div>

      {rows.length === 0 ? <Empty /> : (
        <div className="rows">
          <div className={`rows-head ${cols}`}>
            <span>{t("patients.code")}</span><span>{t("common.name")}</span><span>{t("patients.birthDate")}</span><span>{t("patients.gender")}</span><span>{t("common.phone")}</span><span>{t("patients.registered")}</span><span className="text-right">{t("patients.tabs.visits")}</span>
          </div>
          {rows.map((p) => (
            <Link key={p.id} href={`/patients/${p.id}`} className={`row-card ${cols}`}>
              <span className="text-sm text-ink-muted" data-label={t("patients.code")}>{p.code}</span>
              <span className="font-medium text-ink-strong">
                {p.firstName} {p.lastName}
                {!p.isActive && <span className="ml-2"><Badge value="INACTIVE" label={t("common.inactive")} /></span>}
                {p.allergies && <span className="block text-xs text-red-alert">{t("patients.allergies")}: {p.allergies}</span>}
              </span>
              <span className="text-sm">{fmtDay(p.birthDate)}{p.birthDate && <span className="text-ink-muted"> ({ageYears(p.birthDate)})</span>}</span>
              <span className="text-sm">{g(p.gender)}</span>
              <span className="text-sm">{p.phone ?? "—"}</span>
              <span className="text-sm text-ink-muted">{fmtDate(p.createdAt)}</span>
              <span className="text-right text-sm">{p._count.examinations}</span>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} />
    </div>
  );
}
