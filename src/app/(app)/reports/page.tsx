import { redirect } from "next/navigation";
import { Receipt, Banknote, Undo2, TrendingDown, Scale, Hourglass, CalendarCheck, UserX, CalendarX } from "lucide-react";
import { getCtx } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { rangeFromQuery } from "@/lib/dates";
import { fmtMoney, fmtDate } from "@/lib/format";
import { financialReport, appointmentReport, depLabel } from "@/lib/reports";
import { PageHeader, StatTile, QueryTabs, Empty } from "@/components/ui";
import { DateRange } from "@/components/DateRange";
import { ExportButtons } from "@/components/Filters";

export const metadata = { title: "Raportet" };

function Bars({ rows }: { rows: { label: string; value: number; text: string; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  if (!rows.length) return <p className="text-sm text-ink-muted">—</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => (
        <li key={i} className="text-sm">
          <div className="flex justify-between gap-3"><span className="truncate">{r.label}{r.sub && <span className="text-xs text-ink-muted"> · {r.sub}</span>}</span><span className="shrink-0 font-semibold">{r.text}</span></div>
          <div className="mt-1 h-2 rounded-full bg-th-bg"><div className="h-2 rounded-full bg-primary" style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  const canFin = ctx.can("finance.read") && ctx.can("reports.view");
  const canAppt = ctx.can("reports.view");
  if (!canFin && !canAppt) redirect("/forbidden");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tab = sp.tab === "appointments" || !canFin ? "appointments" : "financial";
  const { from, to, fromStr, toStr } = rangeFromQuery(sp, "month");
  const days = Math.round((to.getTime() - from.getTime()) / 86400000);
  const group = days > 62 ? "month" : "day";

  return (
    <div className="space-y-5">
      <PageHeader title={t("reports.title")} actions={<ExportButtons base={`/api/export/${tab}${group === "month" ? "?group=month" : ""}`} />} />
      <QueryTabs current={tab} tabs={[...(canFin ? [{ key: "financial", label: t("reports.financial") }] : []), { key: "appointments", label: t("reports.appointments") }]} />
      <DateRange from={fromStr} to={toStr} />
      {tab === "financial" ? await (async () => {
        const r = await financialReport(ctx.clinicId, from, to, group);
        const max = r.series.reduce((m, s) => Math.max(m, Math.abs(Number(s.collected)), Number(s.expenses)), 1);
        return <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatTile color="blue" icon={<Receipt size={22} />} value={fmtMoney(r.invoiced)} label={`${t("finance.invoiced")} (${r.invoiceCount})`} />
            <StatTile color="green" icon={<Banknote size={22} />} value={fmtMoney(r.collected)} label={t("finance.collected")} />
            <StatTile color="purple" icon={<Undo2 size={22} />} value={fmtMoney(r.refunded)} label={t("finance.refunded")} />
            <StatTile color="red" icon={<TrendingDown size={22} />} value={fmtMoney(r.expenses)} label={t("finance.cash.expenses")} />
            <StatTile color="teal" icon={<Scale size={22} />} value={fmtMoney(r.net)} label={t("finance.netCash")} />
            <StatTile color="orange" icon={<Hourglass size={22} />} value={fmtMoney(r.outstanding)} label={t("finance.outstanding")} />
          </div>
          <div className="card">
            <h2 className="card-title mb-3">{group === "month" ? t("finance.monthly") : t("finance.daily")}</h2>
            {r.series.length === 0 ? <Empty /> : (
              <div className="overflow-x-auto">
                <div className="flex h-48 w-full items-end gap-1.5" role="img" aria-label={t("finance.collected")}>
                  {r.series.map((s) => (
                    <div key={s.key} className="flex min-w-[22px] max-w-[64px] flex-1 flex-col items-center justify-end gap-0.5" title={`${s.key}: ${fmtMoney(s.collected)} / −${fmtMoney(s.expenses)}`}>
                      <div className="flex h-40 w-full items-end gap-0.5">
                        <div className="w-1/2 rounded-t bg-primary" style={{ height: `${(Math.max(0, Number(s.collected)) / max) * 100}%` }} />
                        <div className="w-1/2 rounded-t bg-orange" style={{ height: `${(Number(s.expenses) / max) * 100}%` }} />
                      </div>
                      <span className="text-[10px] text-ink-muted">{group === "month" ? s.key.slice(5) : s.key.slice(8)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex gap-4 text-xs text-ink-muted"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary" />{t("finance.collected")}</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-orange" />{t("finance.cash.expenses")}</span></div>
              </div>
            )}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="card"><h2 className="card-title mb-3">{t("finance.byMethod")}</h2><Bars rows={r.byMethod.map((b) => ({ label: t(`finance.methods.${b.label}`), value: Number(b.amount), text: fmtMoney(b.amount), sub: String(b.count) }))} /></div>
            <div className="card"><h2 className="card-title mb-3">{t("finance.byDoctor")}</h2><Bars rows={r.byDoctor.map((b) => ({ label: b.key === "-" ? t("finance.noDoctor") : b.label, value: Number(b.amount), text: fmtMoney(b.amount) }))} /></div>
            <div className="card"><h2 className="card-title mb-3">{t("finance.byDepartment")}</h2><Bars rows={r.byDepartment.map((b) => ({ label: b.key === "-" ? t("finance.noDepartment") : depLabel(b.label, locale), value: Number(b.amount), text: fmtMoney(b.amount) }))} /></div>
            <div className="card"><h2 className="card-title mb-3">{t("finance.topServices")}</h2><Bars rows={r.byService.slice(0, 10).map((b) => ({ label: b.label, value: Number(b.amount), text: fmtMoney(b.amount), sub: `×${b.count}` }))} /></div>
            <div className="card"><h2 className="card-title mb-3">{t("finance.expensesTitle")}</h2><Bars rows={r.byCategory.map((b) => ({ label: t(`finance.expenseCats.${b.label}`), value: Number(b.amount), text: fmtMoney(b.amount) }))} /></div>
            <div className="card text-sm">
              <h2 className="card-title mb-3">{t("finance.reports")}</h2>
              <dl className="grid grid-cols-2 gap-y-1.5">
                <dt>{t("finance.invoiced")}</dt><dd className="text-right">{fmtMoney(r.invoiced)}</dd>
                <dt>{t("finance.discount")}</dt><dd className="text-right">{fmtMoney(r.discounts)}</dd>
                <dt>{t("finance.vat")}</dt><dd className="text-right">{fmtMoney(r.tax)}</dd>
                <dt>{t("finance.paid")}</dt><dd className="text-right">{fmtMoney(r.paid)}</dd>
                <dt>{t("finance.refunded")}</dt><dd className="text-right">−{fmtMoney(r.refunded)}</dd>
                <dt className="font-semibold">{t("finance.collected")}</dt><dd className="text-right font-semibold">{fmtMoney(r.collected)}</dd>
                <dt>{t("finance.cash.expenses")}</dt><dd className="text-right">−{fmtMoney(r.expenses)}</dd>
                <dt className="font-semibold text-teal-dark">{t("finance.netCash")}</dt><dd className="text-right font-semibold text-teal-dark">{fmtMoney(r.net)}</dd>
              </dl>
              <p className="mt-3 text-xs text-ink-muted">{fmtDate(from)} – {fmtDate(new Date(to.getTime() - 86400000))}. {t("reports.revenueNote")}</p>
            </div>
          </div>
        </>;
      })() : await (async () => {
        const a = await appointmentReport(ctx.clinicId, from, to);
        return <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile color="teal" icon={<CalendarCheck size={22} />} value={a.total} label={t("common.total")} />
            <StatTile color="purple" icon={<CalendarCheck size={22} />} value={a.byStatus.COMPLETED ?? 0} label={t("appointments.status.COMPLETED")} />
            <StatTile color="orange" icon={<UserX size={22} />} value={a.byStatus.NO_SHOW ?? 0} label={t("appointments.status.NO_SHOW")} />
            <StatTile color="red" icon={<CalendarX size={22} />} value={a.byStatus.CANCELLED ?? 0} label={t("appointments.status.CANCELLED")} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="card"><h2 className="card-title mb-3">{t("reports.byStatus")}</h2><Bars rows={Object.entries(a.byStatus).map(([k, v]) => ({ label: t(`appointments.status.${k}`), value: v, text: String(v) }))} /></div>
            <div className="card"><h2 className="card-title mb-3">{t("dashboard.byDepartment")}</h2><Bars rows={a.byDepartment.map((d) => ({ label: depLabel(d.label, locale), value: d.total, text: String(d.total) }))} /></div>
            <div className="card overflow-x-auto p-0 lg:col-span-2">
              <h2 className="card-title p-4">{t("dashboard.byDoctor")}</h2>
              <table className="table">
                <thead><tr><th>{t("common.doctor")}</th><th className="text-right">{t("common.total")}</th><th className="text-right">{t("appointments.status.COMPLETED")}</th><th className="text-right">{t("appointments.status.NO_SHOW")}</th><th className="text-right">{t("appointments.status.CANCELLED")}</th></tr></thead>
                <tbody>{a.byDoctor.map((d) => <tr key={d.label}><td>{d.label}</td><td className="text-right">{d.total}</td><td className="text-right">{d.completed}</td><td className="text-right">{d.noShow}</td><td className="text-right">{d.cancelled}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        </>;
      })()}
    </div>
  );
}
