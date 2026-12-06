import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Empty } from "@/components/ui";
import { demoSummary, isDemoUser } from "@/lib/demoData";
import { BackupActions, RetentionAction } from "./BackupActions";
import { DemoData } from "./DemoData";

export const metadata = { title: "Kopjet rezervë" };

export default async function Page() {
  const ctx = await requirePage("admin.settings");
  const { t } = await getT();
  const canBackup = ctx.isSuperAdmin && ctx.can("backup.manage");
  const [rows, clinic, anonymized] = await Promise.all([
    canBackup ? prisma.backupRecord.findMany({ orderBy: { createdAt: "desc" }, take: 30 }) : Promise.resolve([]),
    prisma.clinic.findUniqueOrThrow({ where: { id: ctx.clinicId }, select: { retentionYears: true } }),
    prisma.patient.count({ where: { clinicId: ctx.clinicId, anonymizedAt: { not: null } } }),
  ]);
  const canPurge = ctx.can("admin.users");
  const [demo, me] = await Promise.all([
    canPurge ? demoSummary(prisma, ctx.clinicId) : null,
    prisma.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { username: true, email: true } }),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title={`${t("settings.backups")} · ${t("settings.privacy")}`} />
      {demo && (demo.patients > 0 || demo.expenses > 0 || demo.clinicDetails) && (
        <DemoData blocked={isDemoUser(me)} items={[
          { label: t("settings.demoPatients"), n: demo.patients }, { label: t("nav.appointments"), n: demo.appointments }, { label: t("settings.demoExams"), n: demo.examinations },
          { label: t("nav.prescriptions"), n: demo.prescriptions }, { label: t("settings.demoLab"), n: demo.labOrders }, { label: t("settings.demoInvoices"), n: demo.invoices },
          { label: t("settings.demoExpenses"), n: demo.expenses }, { label: t("settings.demoStaff"), n: demo.staff },
        ]} />
      )}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="card-title">{t("settings.backups")}</h2>
          {canBackup && <BackupActions />}
        </div>
        <p className="text-sm">{t("settings.backupNote")}</p>
        {!canBackup ? <p className="rounded-tile bg-th-bg px-4 py-3 text-sm">{t("settings.superOnly")}</p> : rows.length === 0 ? <Empty /> : (
          <table className="table text-sm">
            <thead><tr><th>{t("common.date")}</th><th>{t("settings.file")}</th><th className="text-right">{t("settings.size")}</th><th>SHA-256</th><th /></tr></thead>
            <tbody>{rows.map((b) => (
              <tr key={b.id}><td>{fmtDateTime(b.createdAt)}</td><td className="font-mono text-xs">{b.fileName}</td><td className="text-right">{(b.sizeBytes / 1024).toFixed(0)} KB</td>
                <td className="font-mono text-[10px] text-ink-muted">{b.sha256.slice(0, 16)}…</td>
                <td className="text-right"><a className="btn-secondary btn-sm" href={`/api/backups/${b.id}`}>{t("common.download")}</a></td></tr>
            ))}</tbody>
          </table>
        )}
        <div className="rounded-tile border border-divider bg-page p-3 text-xs text-ink-2">
          <div className="mb-1 font-semibold">{t("settings.restore")}</div>
          {t("settings.restoreHelp")}
          <pre className="mt-2 overflow-x-auto rounded bg-white p-2 font-mono">npm run restore -- storage/backups/&lt;file&gt;.kjbak --yes</pre>
        </div>
      </div>
      <div className="card space-y-3">
        <h2 className="card-title">{t("settings.privacy")}</h2>
        <p className="text-sm">{t("settings.purgeNote")} {t("settings.retention")}: <b>{clinic.retentionYears}</b>. {t("settings.anonymizedCount", { n: anonymized })}</p>
        <p className="text-xs text-orange">{t("settings.retentionHint")}</p>
        <RetentionAction />
      </div>
    </div>
  );
}
