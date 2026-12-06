import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Plus, BookOpen } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { pageParams } from "@/lib/queries";
import { parseDay, endOfDay } from "@/lib/dates";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, SearchBox, Pagination, Empty, Badge } from "@/components/ui";
import { Filters } from "@/components/Filters";

export const metadata = { title: "Laboratori" };
const STATUSES = ["REQUESTED", "SAMPLE_COLLECTED", "IN_PROGRESS", "COMPLETED", "VERIFIED", "CANCELLED"] as const;

export default async function LabPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("lab.read");
  const { t } = await getT();
  const sp = await searchParams;
  const { page, size, skip } = pageParams(sp);
  const q = sp.q?.trim();
  const from = parseDay(sp.from), to = parseDay(sp.to);
  const where: Prisma.LabOrderWhereInput = {
    clinicId: ctx.clinicId,
    ...(sp.status ? { status: sp.status as (typeof STATUSES)[number] } : { status: { not: "CANCELLED" } }),
    ...(sp.abnormal === "1" ? { results: { some: { flag: { in: ["L", "H", "LL", "HH"] } } } } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: endOfDay(to) } : {}) } } : {}),
    ...(q ? { OR: [
      { number: { contains: q, mode: "insensitive" } }, { sampleCode: { contains: q, mode: "insensitive" } },
      { patient: { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } },
    ] } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    prisma.labOrder.findMany({
      where, orderBy: { createdAt: "desc" }, skip, take: size,
      include: { patient: { select: { firstName: true, lastName: true, code: true } }, orderedBy: { select: { title: true, lastName: true } }, results: { select: { flag: true, value: true, labTest: { select: { code: true } } } } },
    }),
    prisma.labOrder.count({ where }),
    prisma.labOrder.groupBy({ by: ["status"], where: { clinicId: ctx.clinicId }, _count: true }),
  ]);
  const cnt = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const cols = "lg:grid-cols-[130px_150px_1.6fr_1fr_2fr_150px]";
  return (
    <div>
      <PageHeader title={t("lab.title")} actions={<>
        <Link href="/laboratory/catalog" className="btn-outline"><BookOpen size={16} />{t("lab.catalog")}</Link>
        {ctx.can("lab.order") && <Link href="/laboratory/new" className="btn-primary"><Plus size={16} />{t("lab.newOrder")}</Link>}
      </>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {(["REQUESTED", "SAMPLE_COLLECTED", "IN_PROGRESS", "COMPLETED"] as const).map((s) => (
          <Link key={s} href={`/laboratory?status=${s}`} className={`tab ${sp.status === s ? "tab-active" : ""}`}>{t(`lab.status.${s}`)} <span className="rounded-pill bg-white px-2 text-xs text-teal-dark">{cnt(s)}</span></Link>
        ))}
        <Link href="/laboratory?abnormal=1" className={`tab ${sp.abnormal === "1" ? "tab-active" : ""}`}>{t("lab.abnormal")}</Link>
      </div>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <SearchBox placeholder={`${t("common.search")}: Nr., ${t("lab.sampleCode")}, ${t("common.patient")}…`} />
        <Filters defs={[
          { key: "from", label: t("common.from"), type: "date" }, { key: "to", label: t("common.to"), type: "date" },
          { key: "status", label: t("common.status"), type: "select", options: STATUSES.map((s) => ({ value: s, label: t(`lab.status.${s}`) })) },
        ]} />
      </div>
      {rows.length === 0 ? <Empty /> : (
        <div className="rows">
          <div className={`rows-head ${cols}`}><span>Nr.</span><span>{t("common.date")}</span><span>{t("common.patient")}</span><span>{t("lab.orderedBy")}</span><span>{t("lab.tests")}</span><span>{t("common.status")}</span></div>
          {rows.map((o) => {
            const abn = o.results.filter((r) => r.flag && r.flag !== "N").length;
            return (
              <Link key={o.id} href={`/laboratory/${o.id}`} className={`row-card ${cols}`}>
                <span className="text-sm font-semibold">{o.number}</span>
                <span className="text-sm">{fmtDateTime(o.createdAt)}</span>
                <span className="font-medium text-ink-strong">{o.patient.firstName} {o.patient.lastName} <span className="text-xs text-ink-muted">· {o.patient.code}</span></span>
                <span className="text-sm">{o.orderedBy.title} {o.orderedBy.lastName}</span>
                <span className="truncate text-sm">{o.results.map((r) => r.labTest.code).join(", ")} {abn > 0 && <span className="ml-1 badge bg-red-bg text-red-dark">{abn} {t("lab.abnormal").toLowerCase()}</span>}</span>
                <span><Badge value={o.status} label={t(`lab.status.${o.status}`)} /></span>
              </Link>
            );
          })}
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} />
    </div>
  );
}
