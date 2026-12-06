import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { pageParams } from "@/lib/queries";
import { parseDay, endOfDay } from "@/lib/dates";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, SearchBox, Pagination, Empty, Badge } from "@/components/ui";
import { Filters } from "@/components/Filters";

export const metadata = { title: "Recetat" };

export default async function RxList({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("prescriptions.read");
  const { t } = await getT();
  const sp = await searchParams;
  const { page, size, skip } = pageParams(sp);
  const q = sp.q?.trim();
  const from = parseDay(sp.from), to = parseDay(sp.to);
  const where: Prisma.PrescriptionWhereInput = {
    clinicId: ctx.clinicId,
    ...(sp.status ? { status: sp.status as "DRAFT" } : { status: { not: "CANCELLED" } }),
    ...(sp.doctorId ? { doctorId: sp.doctorId } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: endOfDay(to) } : {}) } } : {}),
    ...(q ? { OR: [
      { number: { contains: q, mode: "insensitive" } },
      { patient: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } },
      { items: { some: { medicationName: { contains: q, mode: "insensitive" } } } },
    ] } : {}),
  };
  const [rows, total, doctors] = await Promise.all([
    prisma.prescription.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: size, include: { patient: { select: { firstName: true, lastName: true, code: true } }, doctor: { select: { title: true, lastName: true } }, items: { select: { medicationName: true } } } }),
    prisma.prescription.count({ where }),
    prisma.user.findMany({ where: { clinicId: ctx.clinicId, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } }),
  ]);
  const cols = "lg:grid-cols-[150px_140px_1.5fr_1fr_2.5fr_150px]";
  return (
    <div>
      <PageHeader title={t("rx.title")} actions={ctx.can("prescriptions.write") && <Link href="/prescriptions/new" className="btn-primary"><Plus size={16} />{t("rx.new")}</Link>} />
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <SearchBox placeholder={`${t("common.search")}: ${t("rx.number")}, ${t("common.patient")}, ${t("rx.medication")}…`} />
        <Filters defs={[
          { key: "from", label: t("common.from"), type: "date" }, { key: "to", label: t("common.to"), type: "date" },
          { key: "doctorId", label: t("common.doctor"), type: "select", options: doctors.map((d) => ({ value: d.id, label: `${d.title ?? ""} ${d.firstName} ${d.lastName}` })) },
          { key: "status", label: t("common.status"), type: "select", options: ["DRAFT", "FINALIZED", "CANCELLED"].map((s) => ({ value: s, label: t(`rx.status.${s}`) })) },
        ]} />
      </div>
      {rows.length === 0 ? <Empty /> : (
        <div className="rows">
          <div className={`rows-head ${cols}`}><span>{t("rx.number")}</span><span>{t("common.date")}</span><span>{t("common.patient")}</span><span>{t("common.doctor")}</span><span>{t("rx.medication")}</span><span>{t("common.status")}</span></div>
          {rows.map((r) => (
            <Link key={r.id} href={`/prescriptions/${r.id}`} className={`row-card ${cols}`}>
              <span className="text-sm font-semibold">{r.number}</span>
              <span className="text-sm">{fmtDateTime(r.createdAt)}</span>
              <span className="font-medium text-ink-strong">{r.patient.firstName} {r.patient.lastName} <span className="text-xs text-ink-muted">· {r.patient.code}</span></span>
              <span className="text-sm">{r.doctor.title} {r.doctor.lastName}</span>
              <span className="truncate text-sm">{r.items.map((i) => i.medicationName).join(", ")}</span>
              <span><Badge value={r.status} label={t(`rx.status.${r.status}`)} /></span>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} />
    </div>
  );
}
