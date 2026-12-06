import Link from "next/link";
import { Wallet, ArrowDownCircle, ArrowUpCircle, Scale } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader, Badge, StatTile, Empty } from "@/components/ui";
import { fmtMoney, fmtTime, fmtDay } from "@/lib/format";
import { dec } from "@/lib/finance";
import { todayKey } from "@/lib/cash";
import { CashActions } from "./CashActions";
import { FinanceTabs } from "@/components/FinanceTabs";

export const metadata = { title: "Arka ditore" };

export default async function CashPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance.cash");
  const { t } = await getT();
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? new Date(sp.date + "T00:00:00Z") : todayKey();
  const isToday = date.getTime() === todayKey().getTime();
  const [session, history] = await Promise.all([
    prisma.cashSession.findUnique({
      where: { clinicId_date: { clinicId: ctx.clinicId, date } },
      include: { entries: { orderBy: { createdAt: "desc" } }, openedBy: { select: { firstName: true, lastName: true } }, closedBy: { select: { firstName: true, lastName: true } } },
    }),
    prisma.cashSession.findMany({ where: { clinicId: ctx.clinicId }, orderBy: { date: "desc" }, take: 14, include: { entries: { select: { amount: true } } } }),
  ]);
  const sum = (types: string[]) => (session?.entries ?? []).filter((e) => types.includes(e.type)).reduce((a, e) => a.plus(e.amount), dec(0));
  const opening = sum(["OPENING"]), income = sum(["INCOME", "PAYMENT", "REFUND"]), expenses = sum(["EXPENSE"]).abs();
  const balance = opening.plus(income).minus(expenses);
  const typeLabel: Record<string, string> = { OPENING: t("finance.cash.start"), INCOME: t("finance.cash.in"), PAYMENT: t("finance.payment"), REFUND: t("finance.refund"), EXPENSE: t("finance.cash.expenses") };

  return (
    <div className="space-y-5">
      <FinanceTabs ctx={ctx} t={t} current="cash" />
      <PageHeader
        title={t("finance.cash.title")}
        subtitle={`${fmtDay(date)}${session ? ` · ${t("finance.cash.status")}: ${session.status === "OPEN" ? t("finance.cash.open") : t("finance.cash.closed")}` : ""}`}
        actions={ctx.can("finance.cash") && isToday && <CashActions state={session ? session.status : "NONE"} balance={balance.toString()} canExpense={ctx.can("finance.expenses")} />}
      />
      {!session ? <Empty>{t("finance.cash.notOpen")}</Empty> : <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile color="purple" icon={<Wallet size={22} />} value={fmtMoney(opening)} label={t("finance.cash.start")} />
          <StatTile color="green" icon={<ArrowDownCircle size={22} />} value={fmtMoney(income)} label={t("finance.cash.income")} />
          <StatTile color="red" icon={<ArrowUpCircle size={22} />} value={fmtMoney(expenses)} label={t("finance.cash.expenses")} />
          <StatTile color="teal" icon={<Scale size={22} />} value={fmtMoney(balance)} label={t("finance.cash.balance")} />
        </div>
        {session.status === "CLOSED" && (
          <p className="rounded-tile bg-th-bg px-4 py-2 text-sm">
            {t("finance.cash.closedMsg")} {t("finance.cash.counted")}: <b>{fmtMoney(session.countedCash)}</b> · {t("finance.cash.difference")}: <b className={dec(session.countedCash).minus(dec(session.closingBalance)).isZero() ? "text-green" : "text-red-dark"}>{fmtMoney(dec(session.countedCash).minus(dec(session.closingBalance)))}</b>
            {session.closedBy && ` · ${session.closedBy.firstName} ${session.closedBy.lastName} ${fmtTime(session.closedAt)}`}
          </p>
        )}
        <div className="card overflow-x-auto p-0">
          <h2 className="card-title p-4">{t("finance.cash.transactions")}</h2>
          <table className="table">
            <thead><tr><th>{t("finance.cash.time")}</th><th>{t("common.type")}</th><th>{t("finance.cash.entry")}</th><th className="text-right">{t("finance.cash.in")}</th><th className="text-right">{t("finance.cash.out")}</th></tr></thead>
            <tbody>
              {session.entries.map((e) => (
                <tr key={e.id}>
                  <td>{fmtTime(e.createdAt)}</td>
                  <td><Badge value={e.amount.isNegative() ? "CANCELLED" : e.type === "OPENING" ? "OPEN" : "PAID"} label={typeLabel[e.type] ?? e.type} /></td>
                  <td>{e.description}</td>
                  <td className="text-right text-green">{e.amount.isNegative() ? "" : fmtMoney(e.amount)}</td>
                  <td className="text-right text-red-dark">{e.amount.isNegative() ? fmtMoney(e.amount.abs()) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      <div className="card">
        <h2 className="card-title mb-3">{t("finance.cash.history")}</h2>
        <div className="flex flex-wrap gap-2">
          {history.map((h) => {
            const key = h.date.toISOString().slice(0, 10);
            const bal = h.entries.reduce((a, e) => a.plus(e.amount), dec(0));
            return (
              <Link key={h.id} href={`/finance/cash?date=${key}`} className={`rounded-tile border px-3 py-2 text-xs ${date.getTime() === h.date.getTime() ? "border-primary bg-primary-tint" : "border-divider hover:bg-page"}`}>
                <div className="font-semibold">{fmtDay(h.date)}</div><div className="text-ink-muted">{fmtMoney(bal)} · {h.status === "OPEN" ? t("finance.cash.open") : t("finance.cash.closed")}</div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
