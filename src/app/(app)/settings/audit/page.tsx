import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { pageParams } from "@/lib/queries";
import { parseDay, endOfDay } from "@/lib/dates";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Pagination, Empty, Badge } from "@/components/ui";
import { Filters } from "@/components/Filters";

export const metadata = { title: "Ditari i aktiviteteve" };
const ACTIONS = ["LOGIN", "LOGIN_FAILED", "READ", "CREATE", "UPDATE", "DELETE", "FINALIZE", "PRINT", "EXPORT", "BACKUP", "RETENTION", "SWITCH_CLINIC"];
const TONE: Record<string, string> = { LOGIN: "OPEN", LOGIN_FAILED: "CANCELLED", DELETE: "CANCELLED", CREATE: "PAID", UPDATE: "ISSUED", FINALIZE: "FINALIZED", EXPORT: "PARTIALLY_PAID", PRINT: "DRAFT", READ: "DRAFT" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("audit.read");
  const { t } = await getT();
  const sp = await searchParams;
  const { page, size, skip } = pageParams(sp, 50);
  const from = parseDay(sp.from), to = parseDay(sp.to);
  const where: Prisma.AuditLogWhereInput = {
    clinicId: ctx.clinicId,
    ...(sp.action && ACTIONS.includes(sp.action) ? { action: sp.action } : {}),
    ...(sp.userId ? { userId: sp.userId } : {}),
    ...(sp.entity ? { entity: sp.entity } : {}),
    ...(sp.patientId ? { patientId: sp.patientId } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: endOfDay(to) } : {}) } } : {}),
  };
  const [rows, total, users, entities] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: size, include: { user: { select: { firstName: true, lastName: true, username: true } } } }),
    prisma.auditLog.count({ where }),
    prisma.user.findMany({ where: { clinicId: ctx.clinicId }, select: { id: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } }),
    prisma.auditLog.findMany({ where: { clinicId: ctx.clinicId }, distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
  ]);
  const patientIds = [...new Set(rows.map((r) => r.patientId).filter(Boolean))] as string[];
  const patients = new Map((await prisma.patient.findMany({ where: { id: { in: patientIds }, clinicId: ctx.clinicId }, select: { id: true, code: true, firstName: true, lastName: true } })).map((p) => [p.id, p]));
  return (
    <div>
      <PageHeader title={t("settings.audit")} subtitle={t("settings.auditNote")} />
      <div className="mb-4">
        <Filters defs={[
          { key: "from", label: t("common.from"), type: "date" }, { key: "to", label: t("common.to"), type: "date" },
          { key: "action", label: t("settings.action"), type: "select", options: ACTIONS.map((a) => ({ value: a, label: a })) },
          { key: "userId", label: t("settings.user"), type: "select", options: users.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName}` })) },
          { key: "entity", label: t("settings.entity"), type: "select", options: entities.map((e) => ({ value: e.entity, label: e.entity })) },
        ]} />
      </div>
      {rows.length === 0 ? <Empty /> : (
        <div className="card overflow-x-auto p-0">
          <table className="table text-sm">
            <thead><tr><th>{t("common.date")}</th><th>{t("settings.user")}</th><th>{t("settings.action")}</th><th>{t("settings.entity")}</th><th>{t("common.patient")}</th><th>{t("common.details")}</th><th>{t("settings.ip")}</th></tr></thead>
            <tbody>{rows.map((r) => {
              const p = r.patientId ? patients.get(r.patientId) : null;
              const det = r.details ? JSON.stringify(r.details) : "";
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(r.createdAt)}</td>
                  <td>{r.user ? `${r.user.firstName} ${r.user.lastName}` : "—"}</td>
                  <td><Badge value={TONE[r.action] ?? "DRAFT"} label={r.action} /></td>
                  <td>{r.entity}{r.entityId && <span className="block font-mono text-[10px] text-ink-muted">{r.entityId}</span>}</td>
                  <td>{p ? <Link className="text-primary hover:underline" href={`/patients/${p.id}`}>{p.firstName} {p.lastName}</Link> : "—"}</td>
                  <td className="max-w-xs truncate font-mono text-[11px]" title={det}>{det}</td>
                  <td className="font-mono text-xs">{r.ip}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pageSize={size} total={total} />
    </div>
  );
}
