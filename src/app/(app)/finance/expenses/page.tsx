import { requirePage } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { rangeFromQuery } from "@/lib/dates";
import { fmtDate, fmtMoney } from "@/lib/format";
import { dec } from "@/lib/finance";
import { PageHeader, Empty } from "@/components/ui";
import { DateRange } from "@/components/DateRange";
import { ExportButtons } from "@/components/Filters";
import { FinanceTabs } from "@/components/FinanceTabs";
import { ExpenseActions, DeleteExpense } from "./ExpenseActions";

export const metadata = { title: "Shpenzimet" };
const CATS = ["SUPPLIES", "RENT", "UTILITIES", "SALARIES", "EQUIPMENT", "MAINTENANCE", "OTHER"];

export default async function Expenses({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance.read");
  const { t } = await getT();
  const sp = await searchParams;
  const { from, to, fromStr, toStr } = rangeFromQuery(sp, "month");
  const cat = CATS.includes(sp.category ?? "") ? sp.category : undefined;
  const rows = await prisma.expense.findMany({
    where: { clinicId: ctx.clinicId, spentAt: { gte: from, lt: to }, ...(cat ? { category: cat } : {}) },
    orderBy: { spentAt: "desc" }, take: 500, include: { createdBy: { select: { firstName: true, lastName: true } } },
  });
  const total = rows.reduce((a, e) => a.plus(e.amount), dec(0));
  const byCat = new Map<string, ReturnType<typeof dec>>();
  rows.forEach((e) => byCat.set(e.category, (byCat.get(e.category) ?? dec(0)).plus(e.amount)));
  const canEdit = ctx.can("finance.expenses");
  return (
    <div>
      <FinanceTabs ctx={ctx} t={t} current="expenses" />
      <PageHeader title={t("finance.expensesTitle")} actions={<><ExportButtons base="/api/export/expenses" />{canEdit && <ExpenseActions />}</>} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <DateRange from={fromStr} to={toStr} />
        <div className="flex flex-wrap gap-1">
          {["", ...CATS].map((c) => {
            const q = new URLSearchParams({ from: fromStr, to: toStr, ...(c ? { category: c } : {}) });
            return <a key={c} href={`/finance/expenses?${q}`} className={`tab ${(cat ?? "") === c ? "tab-active" : ""}`}>{c ? t(`finance.expenseCats.${c}`) : t("common.all")}</a>;
          })}
        </div>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card"><div className="detail-label">{t("common.total")}</div><div className="text-lg font-semibold text-red-dark">{fmtMoney(total)}</div></div>
        {[...byCat.entries()].sort((a, b) => b[1].cmp(a[1])).slice(0, 3).map(([c, v]) => (
          <div key={c} className="card"><div className="detail-label">{t(`finance.expenseCats.${c}`)}</div><div className="text-lg font-semibold">{fmtMoney(v)}</div></div>
        ))}
      </div>
      {rows.length === 0 ? <Empty /> : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead><tr><th>{t("common.date")}</th><th>{t("common.category")}</th><th>{t("common.description")}</th><th>{t("finance.supplier")}</th><th>{t("common.method")}</th><th className="text-right">{t("common.amount")}</th><th>{t("common.by")}</th><th /></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{fmtDate(e.spentAt)}</td><td>{t(`finance.expenseCats.${e.category}`)}</td><td>{e.description}</td><td>{e.supplier ?? "—"}</td>
                  <td>{t(`finance.methods.${e.method}`)}{e.cashSessionId && <span className="text-xs text-ink-muted"> · {t("nav.cash")}</span>}</td>
                  <td className="text-right font-semibold">{fmtMoney(e.amount)}</td><td className="text-sm">{e.createdBy.firstName} {e.createdBy.lastName}</td>
                  <td className="text-right">{canEdit && !e.cashSessionId && <DeleteExpense id={e.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-muted">{t("finance.expenseNote")}</p>
    </div>
  );
}
