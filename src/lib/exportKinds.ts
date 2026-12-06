import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Ctx } from "@/lib/auth/context";
import type { Permission } from "@/lib/auth/permissions";
import { makeT } from "@/lib/i18n";
import { examWhere, patientWhere } from "@/lib/queries";
import { parseDay, endOfDay, rangeFromQuery, ymd } from "@/lib/dates";
import { fmtDate, fmtDateTime, ageYears } from "@/lib/format";
import { dec, balanceDue } from "@/lib/finance";
import { financialReport, appointmentReport, depLabel } from "@/lib/reports";
import { periodLabel, type ExportSpec, type Cell } from "@/lib/exporters";

const MAX = 5000; // hard cap per export
type SP = Record<string, string | undefined>;

export const EXPORTS: Record<string, { perms: Permission[]; docType?: string }> = {
  patients: { perms: ["patients.export"] },
  examinations: { perms: ["reports.view"] },
  appointments: { perms: ["reports.view"] },
  invoices: { perms: ["finance.read"] },
  payments: { perms: ["finance.read"] },
  expenses: { perms: ["finance.read"] },
  financial: { perms: ["reports.view", "finance.read"], docType: "FINANCIAL_REPORT" },
};

const docN = (d: { title: string | null; firstName: string; lastName: string } | null | undefined) => (d ? `${d.title ? d.title + " " : ""}${d.firstName} ${d.lastName}` : "");

export async function buildExport(kind: string, ctx: Ctx, sp: SP): Promise<ExportSpec> {
  const t = makeT(ctx.locale);
  const L = ctx.locale;
  const stamp = ymd(new Date());
  switch (kind) {
    case "patients": {
      // Data minimisation: no personal number or clinical history in list exports.
      const rows = await prisma.patient.findMany({ where: patientWhere(ctx.clinicId, sp), orderBy: { lastName: "asc" }, take: MAX,
        select: { code: true, firstName: true, lastName: true, parentName: true, gender: true, birthDate: true, phone: true, email: true, city: true, createdAt: true, isActive: true } });
      return { filename: `pacientet-${stamp}`, title: t("patients.title"), sheets: [{ title: t("patients.title"), cols: [
        { header: t("common.code"), width: 12 }, { header: t("common.name"), width: 26 }, { header: t("patients.gender"), width: 8 }, { header: t("patients.birthDate"), width: 12 },
        { header: t("patients.age"), width: 7, kind: "int" }, { header: t("common.phone"), width: 16 }, { header: t("common.email"), width: 22 }, { header: t("common.city"), width: 14 }, { header: t("common.createdAt"), width: 12 },
      ], rows: rows.map((p) => [p.code, `${p.firstName} ${p.parentName ? p.parentName + " " : ""}${p.lastName}${p.isActive ? "" : ` (${t("common.inactive")})`}`, p.gender === "M" ? t("patients.male") : p.gender === "F" ? t("patients.female") : p.gender ? t("patients.other") : "", fmtDate(p.birthDate), ageYears(p.birthDate), p.phone, p.email, p.city, fmtDate(p.createdAt)]) }] };
    }
    case "examinations": {
      const rows = await prisma.examination.findMany({ where: examWhere(ctx.clinicId, sp), orderBy: { examinedAt: "desc" }, take: MAX,
        include: { patient: { select: { code: true, firstName: true, lastName: true } }, doctor: { select: { title: true, firstName: true, lastName: true } }, department: { select: { nameSq: true, nameEn: true } }, diagnoses: { orderBy: { isPrimary: "desc" } } } });
      return { filename: `vizitat-${stamp}`, title: t("exams.title"), subtitle: filterSubtitle(t, sp), sheets: [{ title: t("exams.title"), cols: [
        { header: t("common.date"), width: 15 }, { header: t("common.patient"), width: 24 }, { header: t("common.doctor"), width: 20 }, { header: t("common.department"), width: 18 },
        { header: t("exams.diagnosis"), width: 34 }, { header: t("common.status"), width: 12 },
      ], rows: rows.map((e) => [fmtDateTime(e.examinedAt), `${e.patient.firstName} ${e.patient.lastName} (${e.patient.code})`, docN(e.doctor), e.department ? (L === "en" ? e.department.nameEn : e.department.nameSq) : "", e.diagnoses.map((d) => `${d.icdCode ? d.icdCode + " " : ""}${d.description}`).join("; "), t(`exams.status.${e.status}`)]) }] };
    }
    case "appointments": {
      const { from, to } = rangeFromQuery(sp, "month");
      const [rows, stats] = await Promise.all([
        prisma.appointment.findMany({ where: { clinicId: ctx.clinicId, startsAt: { gte: from, lt: to }, ...(sp.doctorId ? { doctorId: sp.doctorId } : {}) }, orderBy: { startsAt: "asc" }, take: MAX,
          include: { patient: { select: { code: true, firstName: true, lastName: true } }, doctor: { select: { title: true, firstName: true, lastName: true } }, service: { select: { name: true } }, department: { select: { nameSq: true, nameEn: true } } } }),
        appointmentReport(ctx.clinicId, from, to),
      ]);
      return { filename: `terminet-${stamp}`, title: t("reports.appointments"), subtitle: periodLabel(t, from, to),
        summary: [[t("common.total"), String(stats.total), true], ...Object.entries(stats.byStatus).map(([s, n]) => [t(`appointments.status.${s}`), String(n)] as [string, string])],
        sheets: [
          { title: t("appointments.title"), cols: [{ header: t("common.date"), width: 15 }, { header: t("common.patient"), width: 24 }, { header: t("common.doctor"), width: 20 }, { header: t("common.department"), width: 16 }, { header: t("finance.service"), width: 18 }, { header: t("common.status"), width: 12 }],
            rows: rows.map((a) => [fmtDateTime(a.startsAt), `${a.patient.firstName} ${a.patient.lastName} (${a.patient.code})`, docN(a.doctor), a.department ? (L === "en" ? a.department.nameEn : a.department.nameSq) : "", a.service?.name ?? "", t(`appointments.status.${a.status}`)]) },
          { title: t("common.doctor"), cols: [{ header: t("common.doctor"), width: 26 }, { header: t("common.total"), width: 10, kind: "int" }, { header: t("appointments.status.COMPLETED"), width: 12, kind: "int" }, { header: t("appointments.status.NO_SHOW"), width: 12, kind: "int" }, { header: t("appointments.status.CANCELLED"), width: 12, kind: "int" }],
            rows: stats.byDoctor.map((d) => [d.label, d.total, d.completed, d.noShow, d.cancelled]) },
        ] };
    }
    case "invoices": {
      const from = parseDay(sp.from), to = parseDay(sp.to);
      const where: Prisma.InvoiceWhereInput = { clinicId: ctx.clinicId,
        ...(sp.status === "open" ? { status: { in: ["ISSUED", "PARTIALLY_PAID"] } } : sp.status ? { status: sp.status as "PAID" } : {}),
        ...(sp.doctorId ? { doctorId: sp.doctorId } : {}),
        ...(from || to ? { issueDate: { ...(from ? { gte: from } : {}), ...(to ? { lt: endOfDay(to) } : {}) } } : {}) };
      const rows = await prisma.invoice.findMany({ where, orderBy: { issueDate: "desc" }, take: MAX, include: { patient: { select: { code: true, firstName: true, lastName: true } }, doctor: { select: { title: true, firstName: true, lastName: true } } } });
      const live = rows.filter((r) => r.status !== "CANCELLED");
      const sum = (f: (r: (typeof rows)[number]) => Prisma.Decimal) => live.reduce((a, r) => a.plus(f(r)), dec(0));
      const tot = sum((r) => r.total), paid = sum((r) => r.paidTotal.minus(r.refundedTotal));
      const body: Cell[][] = rows.map((i) => [i.number, fmtDate(i.issueDate), `${i.patient.firstName} ${i.patient.lastName} (${i.patient.code})`, docN(i.doctor), i.total, i.paidTotal.minus(i.refundedTotal), i.status === "CANCELLED" ? null : balanceDue(i.total, i.paidTotal, i.refundedTotal), t(`finance.status.${i.status}`)]);
      body.push([t("common.total"), "", "", "", tot, paid, balanceDue(tot, paid, dec(0)), ""]);
      return { filename: `faturat-${stamp}`, title: t("finance.invoices"), subtitle: filterSubtitle(t, sp), sheets: [{ title: t("finance.invoices"), totalRow: true, cols: [
        { header: t("finance.number"), width: 16 }, { header: t("common.date"), width: 11 }, { header: t("common.patient"), width: 24 }, { header: t("common.doctor"), width: 18 },
        { header: t("finance.total"), width: 11, kind: "money" }, { header: t("finance.paid"), width: 11, kind: "money" }, { header: t("finance.balance"), width: 11, kind: "money" }, { header: t("common.status"), width: 13 },
      ], rows: body }] };
    }
    case "payments": {
      const { from, to } = rangeFromQuery(sp, "month");
      const rows = await prisma.payment.findMany({ where: { clinicId: ctx.clinicId, paidAt: { gte: from, lt: to } }, orderBy: { paidAt: "asc" }, take: MAX,
        include: { invoice: { select: { number: true } }, patient: { select: { code: true, firstName: true, lastName: true } }, receivedBy: { select: { firstName: true, lastName: true } } } });
      const net = rows.reduce((a, p) => (p.type === "REFUND" ? a.minus(p.amount) : a.plus(p.amount)), dec(0));
      const body: Cell[][] = rows.map((p) => [fmtDateTime(p.paidAt), p.invoice.number, `${p.patient.firstName} ${p.patient.lastName}`, p.type === "REFUND" ? t("finance.refund") : t("finance.payment"), t(`finance.methods.${p.method}`), p.type === "REFUND" ? p.amount.neg() : p.amount, `${p.receivedBy.firstName} ${p.receivedBy.lastName}`]);
      body.push([t("common.total"), "", "", "", "", net, ""]);
      return { filename: `pagesat-${stamp}`, title: t("finance.payments"), subtitle: periodLabel(t, from, to), sheets: [{ title: t("finance.payments"), totalRow: true, cols: [
        { header: t("common.date"), width: 15 }, { header: t("finance.number"), width: 15 }, { header: t("common.patient"), width: 22 }, { header: t("common.type"), width: 11 }, { header: t("common.method"), width: 13 }, { header: t("common.amount"), width: 12, kind: "money" }, { header: t("common.by"), width: 16 },
      ], rows: body }] };
    }
    case "expenses": {
      const { from, to } = rangeFromQuery(sp, "month");
      const rows = await prisma.expense.findMany({ where: { clinicId: ctx.clinicId, spentAt: { gte: from, lt: to }, ...(sp.category ? { category: sp.category } : {}) }, orderBy: { spentAt: "asc" }, take: MAX, include: { createdBy: { select: { firstName: true, lastName: true } } } });
      const total = rows.reduce((a, e) => a.plus(e.amount), dec(0));
      const body: Cell[][] = rows.map((e) => [fmtDate(e.spentAt), t(`finance.expenseCats.${e.category}`), e.description, e.supplier, t(`finance.methods.${e.method}`), e.amount, `${e.createdBy.firstName} ${e.createdBy.lastName}`]);
      body.push([t("common.total"), "", "", "", "", total, ""]);
      return { filename: `shpenzimet-${stamp}`, title: t("finance.expensesTitle"), subtitle: periodLabel(t, from, to), sheets: [{ title: t("finance.expensesTitle"), totalRow: true, cols: [
        { header: t("common.date"), width: 11 }, { header: t("common.category"), width: 16 }, { header: t("common.description"), width: 26 }, { header: t("finance.supplier"), width: 16 }, { header: t("common.method"), width: 13 }, { header: t("common.amount"), width: 12, kind: "money" }, { header: t("common.by"), width: 16 },
      ], rows: body }] };
    }
    case "financial": {
      const { from, to } = rangeFromQuery(sp, "month");
      const r = await financialReport(ctx.clinicId, from, to, sp.group === "month" ? "month" : "day");
      const money = (title: string, list: { key: string; label: string; count: number; amount: Prisma.Decimal }[], label = (s: string) => s) => ({
        title, cols: [{ header: t("common.name"), width: 30 }, { header: t("finance.count"), width: 10, kind: "int" as const }, { header: t("finance.revenue"), width: 14, kind: "money" as const }],
        rows: list.map((b) => [b.key === "-" ? "—" : label(b.label), b.count, b.amount] as Cell[]),
      });
      return { filename: `raporti-financiar-${stamp}`, title: t("finance.reports"), subtitle: periodLabel(t, from, to),
        summary: [
          [t("finance.invoiced"), fmt(r.invoiced)], [t("finance.paid"), fmt(r.paid)], [t("finance.refunded"), fmt(r.refunded)],
          [t("finance.collected"), fmt(r.collected), true], [t("finance.cash.expenses"), fmt(r.expenses)], [t("finance.netCash"), fmt(r.net), true], [t("finance.outstanding"), fmt(r.outstanding)],
        ],
        sheets: [
          { title: t("finance.period"), cols: [{ header: t("common.date"), width: 14 }, { header: t("finance.collected"), width: 14, kind: "money" }, { header: t("finance.cash.expenses"), width: 14, kind: "money" }, { header: t("finance.net"), width: 14, kind: "money" }],
            rows: r.series.map((s) => [s.key.length === 7 ? `${s.key.slice(5)}.${s.key.slice(0, 4)}` : fmtDate(parseDay(s.key)), s.collected, s.expenses, s.net]) },
          { title: t("finance.byMethod"), cols: [{ header: t("common.method"), width: 30 }, { header: t("finance.count"), width: 10, kind: "int" }, { header: t("common.amount"), width: 14, kind: "money" }], rows: r.byMethod.map((b) => [t(`finance.methods.${b.label}`), b.count, b.amount]) },
          money(t("finance.byDoctor"), r.byDoctor),
          money(t("finance.byDepartment"), r.byDepartment, (s) => depLabel(s, L)),
          money(t("finance.byService"), r.byService),
          { title: t("finance.expensesTitle"), cols: [{ header: t("common.category"), width: 30 }, { header: t("finance.count"), width: 10, kind: "int" }, { header: t("common.amount"), width: 14, kind: "money" }], rows: r.byCategory.map((b) => [t(`finance.expenseCats.${b.label}`), b.count, b.amount]) },
        ] };
    }
  }
  throw new Error("unknown export");
}

import { fmtMoney } from "@/lib/format";
const fmt = (d: Prisma.Decimal) => fmtMoney(d);
function filterSubtitle(t: ReturnType<typeof makeT>, sp: SP) {
  const from = parseDay(sp.from), to = parseDay(sp.to);
  if (!from && !to) return undefined;
  return `${t("finance.period")}: ${from ? fmtDate(from) : "…"} – ${to ? fmtDate(to) : "…"}`;
}
