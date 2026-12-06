import Link from "next/link";
import type { Ctx } from "@/lib/auth/context";
import type { T } from "@/lib/i18n";

/** Sub-navigation shared by the finance pages. */
export function FinanceTabs({ ctx, t, current }: { ctx: Ctx; t: T; current: "invoices" | "cash" | "expenses" | "reports" }) {
  const tabs = [
    { key: "invoices", href: "/finance/invoices", label: t("finance.invoices"), ok: ctx.can("finance.read") },
    { key: "cash", href: "/finance/cash", label: t("nav.cash"), ok: ctx.can("finance.cash") },
    { key: "expenses", href: "/finance/expenses", label: t("finance.expensesTitle"), ok: ctx.can("finance.read") },
    { key: "reports", href: "/reports", label: t("nav.reports"), ok: ctx.can("reports.view") },
  ].filter((x) => x.ok);
  return (
    <nav className="no-print mb-4 flex flex-wrap gap-1 border-b border-divider">
      {tabs.map((x) => (
        <Link key={x.key} href={x.href} className={`-mb-px border-b-2 px-4 py-2 text-sm ${current === x.key ? "border-primary font-semibold text-primary" : "border-transparent text-ink-2 hover:text-primary"}`}>{x.label}</Link>
      ))}
    </nav>
  );
}
