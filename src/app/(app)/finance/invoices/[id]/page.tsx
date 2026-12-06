import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Pencil, UserRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader, Badge } from "@/components/ui";
import { invoiceFormData } from "@/lib/invoicePage";
import { fmtDate, fmtDateTime, fmtMoney, isoDay } from "@/lib/format";
import { balanceDue, round2 } from "@/lib/finance";
import { InvoiceForm } from "../InvoiceForm";
import { InvoiceActions } from "./InvoiceActions";

export const metadata = { title: "Fatura" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance.read");
  const { t } = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const inv = await prisma.invoice.findFirst({
    where: { id, clinicId: ctx.clinicId },
    include: { patient: { select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true } }, doctor: true, items: true, payments: { include: { receivedBy: { select: { firstName: true, lastName: true } } }, orderBy: { paidAt: "asc" } } },
  });
  if (!inv) notFound();
  const editable = ctx.can("finance.invoice") && inv.status !== "CANCELLED" && inv.payments.length === 0;
  const due = balanceDue(inv.total, inv.paidTotal, inv.refundedTotal);
  const net = inv.paidTotal.minus(inv.refundedTotal);

  if (sp.edit === "1" && editable) {
    const data = await invoiceFormData(ctx);
    // Invoice-level discount = total discount minus the per-line discounts.
    const lineDisc = inv.items.reduce((a, l) => a.plus(round2(l.quantity.mul(l.unitPrice)).minus(l.lineTotal)), inv.discountTotal.mul(0));
    const extra = inv.discountTotal.minus(lineDisc);
    return (
      <div>
        <PageHeader title={`${t("common.edit")} · ${inv.number}`} />
        <InvoiceForm {...data} invoiceId={inv.id} vat={{ enabled: Number(inv.taxRate) > 0, rate: inv.taxRate.toString() }}
          patient={{ id: inv.patient.id, code: inv.patient.code, firstName: inv.patient.firstName, lastName: inv.patient.lastName, phone: inv.patient.phone, birthDate: inv.patient.birthDate?.toISOString() ?? null }}
          initial={{ doctorId: inv.doctorId ?? "", issueDate: isoDay(inv.issueDate), dueDate: inv.dueDate ? isoDay(inv.dueDate) : "", invoiceDiscount: extra.toString(), notes: inv.notes ?? "",
            items: inv.items.map((l) => ({ serviceId: l.serviceId ?? "", description: l.description, quantity: l.quantity.toString(), unitPrice: l.unitPrice.toString(), discountPct: l.discountPct.toString(), departmentId: l.departmentId ?? "" })) }} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-3">{t("finance.invoice")} {inv.number}<Badge value={inv.status} label={t(`finance.status.${inv.status}`)} /></span>}
        subtitle={`${fmtDate(inv.issueDate)}${inv.doctor ? ` · ${inv.doctor.title ?? ""} ${inv.doctor.firstName} ${inv.doctor.lastName}` : ""}`}
        actions={<>
          <Link className="btn-outline" href={`/patients/${inv.patientId}?tab=finance`}><UserRound size={16} />{inv.patient.firstName} {inv.patient.lastName}</Link>
          <a className="btn-outline" href={`/api/pdf/invoice/${inv.id}`} target="_blank" rel="noopener"><Printer size={16} />{t("finance.printInvoice")}</a>
          {editable && <Link className="btn-orange" href={`/finance/invoices/${inv.id}?edit=1`}><Pencil size={16} />{t("common.edit")}</Link>}
          <InvoiceActions id={inv.id} status={inv.status} due={due.toString()} net={net.toString()}
            can={{ pay: ctx.can("finance.payment"), refund: ctx.can("finance.refund"), cancel: ctx.can("finance.invoice") }} />
        </>}
      />
      <div className="grid gap-4 sm:grid-cols-4">
        {[[t("finance.total"), fmtMoney(inv.total), "text-ink-strong"], [t("finance.paid"), fmtMoney(inv.paidTotal), "text-green"], [t("finance.refunded"), fmtMoney(inv.refundedTotal), "text-purple"], [t("finance.balance"), fmtMoney(due), due.gt(0) ? "text-red-dark" : "text-green"]].map(([l, v, c]) => (
          <div key={l} className="card shadow-tile"><div className="detail-label">{l}</div><div className={`text-xl font-bold ${c}`}>{v}</div></div>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>#</th><th>{t("finance.service")}</th><th className="text-right">{t("common.quantity")}</th><th className="text-right">{t("finance.unitPrice")}</th><th className="text-right">{t("finance.discount")}</th><th className="text-right">{t("finance.total")}</th></tr></thead>
          <tbody>
            {inv.items.map((l, i) => <tr key={l.id}><td>{i + 1}</td><td>{l.description}</td><td className="text-right">{Number(l.quantity)}</td><td className="text-right">{fmtMoney(l.unitPrice)}</td><td className="text-right">{Number(l.discountPct) ? `${Number(l.discountPct)}%` : "—"}</td><td className="text-right font-semibold">{fmtMoney(l.lineTotal)}</td></tr>)}
            <tr><td colSpan={5} className="text-right">{t("finance.subtotal")}</td><td className="text-right">{fmtMoney(inv.subtotal)}</td></tr>
            {Number(inv.discountTotal) > 0 && <tr><td colSpan={5} className="text-right">{t("finance.discount").replace(" (%)", "")}</td><td className="text-right">− {fmtMoney(inv.discountTotal)}</td></tr>}
            {Number(inv.taxTotal) > 0 && <tr><td colSpan={5} className="text-right">{t("finance.vat")} ({Number(inv.taxRate)}%)</td><td className="text-right">{fmtMoney(inv.taxTotal)}</td></tr>}
            <tr><td colSpan={5} className="text-right font-bold text-teal-dark">{t("finance.total")}</td><td className="text-right text-lg font-bold text-teal-dark">{fmtMoney(inv.total)}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="card p-0">
        <h2 className="card-title p-4">{t("finance.payments")}</h2>
        {inv.payments.length === 0 ? <p className="px-4 pb-4 text-sm text-ink-muted">{t("common.noData")}</p> : (
          <table className="table">
            <thead><tr><th>{t("common.date")}</th><th>{t("common.type")}</th><th>{t("common.method")}</th><th>{t("common.reference")}</th><th>{t("common.by")}</th><th className="text-right">{t("common.amount")}</th><th /></tr></thead>
            <tbody>{inv.payments.map((p) => (
              <tr key={p.id}>
                <td>{fmtDateTime(p.paidAt)}</td><td><Badge value={p.type === "REFUND" ? "REFUNDED" : "PAID"} label={p.type === "REFUND" ? t("finance.refund") : t("finance.payment")} /></td>
                <td>{t(`finance.methods.${p.method}`)}</td><td>{p.reference ?? ""}</td><td>{p.receivedBy.firstName} {p.receivedBy.lastName}</td>
                <td className="text-right font-semibold">{p.type === "REFUND" ? "− " : ""}{fmtMoney(p.amount)}</td>
                <td><a className="text-primary-link text-sm font-semibold" href={`/api/pdf/receipt/${p.id}`} target="_blank" rel="noopener">{t("finance.printReceipt")}</a></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {inv.notes && <div className="card"><div className="detail-label">{t("common.notes")}</div><p className="whitespace-pre-wrap text-sm">{inv.notes}</p></div>}
    </div>
  );
}
