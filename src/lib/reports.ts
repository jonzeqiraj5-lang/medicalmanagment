import { prisma } from "@/lib/db";
import { dec, round2, type Dec } from "@/lib/finance";
import { ymd } from "@/lib/dates";

type Bucket = { key: string; label: string; count: number; amount: Dec };
function bucket(map: Map<string, Bucket>, key: string, label: string, amount: Dec, count = 1) {
  const b = map.get(key) ?? { key, label, count: 0, amount: dec(0) };
  b.count += count; b.amount = b.amount.plus(amount);
  map.set(key, b);
}
const sorted = (m: Map<string, Bucket>) => [...m.values()].map((b) => ({ ...b, amount: round2(b.amount) })).sort((a, b) => b.amount.cmp(a.amount));

/**
 * Financial summary for [from, to). All arithmetic is exact (Decimal).
 * - invoiced: totals of non-cancelled invoices issued in the period
 * - collected: payments minus refunds dated in the period (any invoice)
 * - revenue by doctor / department / service: invoice line totals (before invoice-level discount and VAT)
 */
export async function financialReport(clinicId: string, from: Date, to: Date, group: "day" | "month" = "day") {
  const [invoices, payments, expenses] = await Promise.all([
    prisma.invoice.findMany({
      where: { clinicId, issueDate: { gte: from, lt: to }, status: { notIn: ["CANCELLED", "DRAFT"] } },
      select: { total: true, paidTotal: true, refundedTotal: true, taxTotal: true, discountTotal: true, doctorId: true,
        doctor: { select: { title: true, firstName: true, lastName: true } },
        items: { select: { lineTotal: true, quantity: true, description: true, serviceId: true, doctorId: true, departmentId: true,
          service: { select: { code: true, name: true, departmentId: true } } } } },
    }),
    prisma.payment.findMany({ where: { clinicId, paidAt: { gte: from, lt: to } }, select: { type: true, method: true, amount: true, paidAt: true } }),
    prisma.expense.findMany({ where: { clinicId, spentAt: { gte: from, lt: to } }, select: { category: true, amount: true, spentAt: true, method: true } }),
  ]);
  const [doctors, departments] = await Promise.all([
    prisma.user.findMany({ where: { clinicId }, select: { id: true, title: true, firstName: true, lastName: true } }),
    prisma.department.findMany({ where: { clinicId }, select: { id: true, nameSq: true, nameEn: true } }),
  ]);
  const docName = new Map(doctors.map((d) => [d.id, `${d.title ? d.title + " " : ""}${d.firstName} ${d.lastName}`]));
  const depName = new Map(departments.map((d) => [d.id, d]));

  let invoiced = dec(0), tax = dec(0), discounts = dec(0), outstanding = dec(0);
  const byDoctor = new Map<string, Bucket>(), byDept = new Map<string, Bucket>(), byService = new Map<string, Bucket>();
  for (const inv of invoices) {
    invoiced = invoiced.plus(inv.total); tax = tax.plus(inv.taxTotal); discounts = discounts.plus(inv.discountTotal);
    const due = inv.total.minus(inv.paidTotal.minus(inv.refundedTotal));
    if (due.gt(0)) outstanding = outstanding.plus(due);
    for (const it of inv.items) {
      const docId = it.doctorId ?? inv.doctorId;
      bucket(byDoctor, docId ?? "-", docId ? docName.get(docId) ?? "—" : "—", it.lineTotal);
      const depId = it.departmentId ?? it.service?.departmentId ?? null;
      const dep = depId ? depName.get(depId) : null;
      bucket(byDept, depId ?? "-", dep ? `${dep.nameSq}|${dep.nameEn}` : "—", it.lineTotal);
      bucket(byService, it.serviceId ?? `free:${it.description}`, it.service ? `${it.service.code} · ${it.service.name}` : it.description, it.lineTotal, Number(it.quantity));
    }
  }
  let paid = dec(0), refunded = dec(0);
  const byMethod = new Map<string, Bucket>();
  const series = new Map<string, { key: string; collected: Dec; expenses: Dec }>();
  const sKey = (d: Date) => (group === "month" ? ymd(d).slice(0, 7) : ymd(d));
  const s = (k: string) => { const v = series.get(k) ?? { key: k, collected: dec(0), expenses: dec(0) }; series.set(k, v); return v; };
  for (const p of payments) {
    const signed = p.type === "REFUND" ? p.amount.neg() : p.amount;
    if (p.type === "REFUND") refunded = refunded.plus(p.amount); else paid = paid.plus(p.amount);
    bucket(byMethod, p.method, p.method, signed);
    const e = s(sKey(p.paidAt)); e.collected = e.collected.plus(signed);
  }
  let spent = dec(0);
  const byCategory = new Map<string, Bucket>();
  for (const x of expenses) {
    spent = spent.plus(x.amount);
    bucket(byCategory, x.category, x.category, x.amount);
    const e = s(sKey(x.spentAt)); e.expenses = e.expenses.plus(x.amount);
  }
  const collected = paid.minus(refunded);
  return {
    invoiceCount: invoices.length,
    invoiced: round2(invoiced), tax: round2(tax), discounts: round2(discounts), outstanding: round2(outstanding),
    paid: round2(paid), refunded: round2(refunded), collected: round2(collected), expenses: round2(spent), net: round2(collected.minus(spent)),
    byMethod: sorted(byMethod), byDoctor: sorted(byDoctor), byDepartment: sorted(byDept), byService: sorted(byService), byCategory: sorted(byCategory),
    series: [...series.values()].sort((a, b) => a.key.localeCompare(b.key)).map((v) => ({ key: v.key, collected: round2(v.collected), expenses: round2(v.expenses), net: round2(v.collected.minus(v.expenses)) })),
  };
}
export type FinancialReport = Awaited<ReturnType<typeof financialReport>>;

/** Appointment statistics for [from, to). */
export async function appointmentReport(clinicId: string, from: Date, to: Date) {
  const rows = await prisma.appointment.findMany({
    where: { clinicId, startsAt: { gte: from, lt: to } },
    select: { status: true, doctor: { select: { id: true, title: true, firstName: true, lastName: true } }, department: { select: { id: true, nameSq: true, nameEn: true } } },
  });
  const byStatus: Record<string, number> = {};
  const byDoctor = new Map<string, { label: string; total: number; completed: number; noShow: number; cancelled: number }>();
  const byDept = new Map<string, { label: string; total: number }>();
  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    const d = byDoctor.get(r.doctor.id) ?? { label: `${r.doctor.title ? r.doctor.title + " " : ""}${r.doctor.firstName} ${r.doctor.lastName}`, total: 0, completed: 0, noShow: 0, cancelled: 0 };
    d.total++; if (r.status === "COMPLETED") d.completed++; if (r.status === "NO_SHOW") d.noShow++; if (r.status === "CANCELLED") d.cancelled++;
    byDoctor.set(r.doctor.id, d);
    const k = r.department?.id ?? "-";
    const dep = byDept.get(k) ?? { label: r.department ? `${r.department.nameSq}|${r.department.nameEn}` : "—", total: 0 };
    dep.total++; byDept.set(k, dep);
  }
  return { total: rows.length, byStatus, byDoctor: [...byDoctor.values()].sort((a, b) => b.total - a.total), byDepartment: [...byDept.values()].sort((a, b) => b.total - a.total) };
}

/** Department labels are stored as "sq|en" to stay locale-neutral until rendering. */
export const depLabel = (label: string, locale: "sq" | "en") => (label.includes("|") ? label.split("|")[locale === "en" ? 1 : 0] : label);
