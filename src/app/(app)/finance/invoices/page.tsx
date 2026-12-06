import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { pageParams } from "@/lib/queries";
import { parseDay, endOfDay } from "@/lib/dates";
import { fmtDate, fmtMoney } from "@/lib/format";
import { balanceDue, dec } from "@/lib/finance";
import { PageHeader, SearchBox, Pagination, Empty, Badge } from "@/components/ui";
import { Filters, ExportButtons } from "@/components/Filters";
import { FinanceTabs } from "@/components/FinanceTabs";

export const metadata = { title: "Faturat" };
const ST = ["ISSUED", "PARTIALLY_PAID", "PAID", "REFUNDED", "CANCELLED"] as const;

export default async function Invoices({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance.read");
  const { t } = await getT();
  const sp = await searchParams;
  const { page, size, skip } = pageParams(sp);
  const q = sp.q?.trim();
  const from = parseDay(sp.from), to = parseDay(sp.to);
  const where: Prisma.InvoiceWhereInput = {
    clinicId: ctx.clinicId,
    ...(sp.status === "open" ? { status: { in: ["ISSUED", "PARTIALLY_PAID"] } } : sp.status ? { status: sp.status as (typeof ST)[number] } : {}),
    ...(sp.doctorId ? { doctorId: sp.doctorId } : {}),
    ...(from || to ? { issueDate: { ...(from ? { gte: from } : {}), ...(to ? { lt: endOfDay(to) } : {}) } } : {}),
    ...(q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { patient: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } }] } : {}),
  };
  const [rows, total, sums, doctors] = await Promise.all([
    prisma.invoice.findMany({ where, orderBy: [{ issueDate: "desc" }, { number: "desc" }], skip, take: size, include: { patient: { select: { firstName: true, lastName: true, code: true } }, doctor: { select: { title: true, lastName: true } } } }),
    prisma.invoice.count({ where }),
    prisma.invoice.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { total: true, paidTotal: true, refundedTotal: true } }),
    prisma.user.findMany({ where: { clinicId: ctx.clinicId, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } }),
  ]);
  const cols = "lg:grid-cols-[150px_110px_1.6fr_1fr_110px_110px_110px_150px]";
  const sTot = dec(sums._sum.total), sPaid = dec(sums._sum.paidTotal), sRef = dec(sums._sum.refundedTotal);
  return (
    <div>
      <FinanceTabs ctx={ctx} t={t} current="invoices" />
      <PageHeader title={t("finance.invoices")} actions={<>
        <ExportButtons base="/api/export/invoices" />
        {ctx.can("finance.invoice") && <Link href="/finance/invoices/new" className="btn-primary"><Plus size={16} />{t("finance.newInvoice")}</Link>}
      </>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {[["", t("finance.all")], ["open", t("finance.open")], ["PAID", t("finance.status.PAID")], ["CANCELLED", t("finance.status.CANCELLED")]].map(([k, l]) => (
          <Link key={k} href={k ? `/finance/invoices?status=${k}` : "/finance/invoices"} className={`tab ${(sp.status ?? "") === k ? "tab-active" : ""}`}>{l}</Link>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <SearchBox placeholder={`${t("common.search")}: ${t("finance.number")}, ${t("common.patient")}…`} />
        <Filters defs={[
          { key: "from", label: t("common.from"), type: "date" }, { key: "to", label: t("common.to"), type: "date" },
          { key: "doctorId", label: t("common.doctor"), type: "select", options: doctors.map((d) => ({ value: d.id, label: `${d.title ?? ""} ${d.firstName} ${d.lastName}` })) },
          { key: "status", label: t("common.status"), type: "select", options: ST.map((s) => ({ value: s, label: t(`finance.status.${s}`) })) },
        ]} />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card"><div className="detail-label">{t("finance.invoiced")}</div><div className="text-lg font-semibold">{fmtMoney(sTot)}</div></div>
        <div className="card"><div className="detail-label">{t("finance.paid")}</div><div className="text-lg font-semibold text-green">{fmtMoney(sPaid.minus(sRef))}</div></div>
        <div className="card"><div className="detail-label">{t("finance.balance")}</div><div className="text-lg font-semibold text-red-dark">{fmtMoney(balanceDue(sTot, sPaid, sRef))}</div></div>
      </div>
      {rows.length === 0 ? <Empty /> : (
        <div className="rows">
          <div className={`rows-head ${cols}`}><span>{t("finance.number")}</span><span>{t("common.date")}</span><span>{t("common.patient")}</span><span>{t("common.doctor")}</span><span className="text-right">{t("finance.total")}</span><span className="text-right">{t("finance.paid")}</span><span className="text-right">{t("finance.balance")}</span><span>{t("common.status")}</span></div>
          {rows.map((i) => (
            <Link key={i.id} href={`/finance/invoices/${i.id}`} className={`row-card ${cols}`}>
              <span className="text-sm font-semibold">{i.number}</span>
              <span className="text-sm">{fmtDate(i.issueDate)}</span>
              <span className="font-medium text-ink-strong">{i.patient.firstName} {i.patient.lastName} <span className="text-xs text-ink-muted">· {i.patient.code}</span></span>
              <span className="text-sm">{i.doctor ? `${i.doctor.title ?? ""} ${i.doctor.lastName}` : "—"}</span>
              <span className="text-right text-sm">{fmtMoney(i.total)}</span>
              <span className="text-right text-sm">{fmtMoney(i.paidTotal.minus(i.refundedTotal))}</span>
              <span className="text-right text-sm font-semibold">{i.status === "CANCELLED" ? "—" : fmtMoney(balanceDue(i.total, i.paidTotal, i.refundedTotal))}</span>
              <span><Badge value={i.status} label={t(`finance.status.${i.status}`)} /></span>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} />
    </div>
  );
}
