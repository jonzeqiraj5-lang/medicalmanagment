import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, UserRound, FileText, ClipboardList } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { audit } from "@/lib/audit";
import { PageHeader, Badge } from "@/components/ui";
import { fmtDateTime, ageYears } from "@/lib/format";
import { pickRange } from "@/lib/lab";
import { LabResults } from "./LabResults";

export const metadata = { title: "Kërkesa laboratorike" };

export default async function LabOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("lab.read");
  const { t } = await getT();
  const { id } = await params;
  const o = await prisma.labOrder.findFirst({
    where: { id, clinicId: ctx.clinicId },
    include: {
      patient: { select: { id: true, code: true, firstName: true, lastName: true, gender: true, birthDate: true } },
      orderedBy: true, collectedBy: true, verifiedBy: true,
      results: { include: { labTest: { include: { ranges: true } }, enteredBy: { select: { firstName: true, lastName: true } } }, orderBy: { labTest: { category: "asc" } } },
    },
  });
  if (!o) notFound();
  await audit(ctx, { action: "READ", entity: "LabOrder", entityId: id, patientId: o.patientId });
  const age = ageYears(o.patient.birthDate);
  const nm = (u: { title?: string | null; firstName: string; lastName: string } | null) => (u ? `${u.title ?? ""} ${u.firstName} ${u.lastName}`.trim() : "—");
  const rows = o.results.map((r) => {
    const rg = pickRange(r.labTest.ranges, o.patient.gender, age);
    return {
      id: r.id, labTestId: r.labTestId, code: r.labTest.code, name: r.labTest.name, category: r.labTest.category, unit: r.unit ?? r.labTest.unit,
      value: r.value ?? "", comment: r.comment ?? "", flag: r.flag,
      range: rg ? { low: rg.low?.toString() ?? null, high: rg.high?.toString() ?? null, criticalLow: rg.criticalLow?.toString() ?? null, criticalHigh: rg.criticalHigh?.toString() ?? null, text: rg.text } : null,
    };
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-3">{o.number}<Badge value={o.status} label={t(`lab.status.${o.status}`)} /></span>}
        subtitle={`${fmtDateTime(o.createdAt)} · ${t("lab.orderedBy")}: ${nm(o.orderedBy)}`}
        actions={<>
          <Link className="btn-outline" href={`/patients/${o.patientId}`}><UserRound size={16} />{o.patient.firstName} {o.patient.lastName}</Link>
          {o.examinationId && <Link className="btn-outline" href={`/examinations/${o.examinationId}`}><ClipboardList size={16} />{t("rx.fromExam")}</Link>}
          {o.invoiceId && ctx.can("finance.read") && <Link className="btn-outline" href={`/finance/invoices/${o.invoiceId}`}><FileText size={16} />{t("lab.invoice")}</Link>}
          <a className="btn-outline" href={`/api/pdf/lab/${o.id}`} target="_blank" rel="noopener"><Printer size={16} />{t("lab.printReport")}</a>
        </>}
      />
      <div className="grid gap-4 md:grid-cols-4">
        {[[t("lab.sampleCode"), o.sampleCode], [t("lab.sampleType"), o.sampleType], [t("lab.collectedAt"), o.collectedAt ? `${fmtDateTime(o.collectedAt)} · ${nm(o.collectedBy)}` : "—"], [t("lab.verifiedBy"), o.verifiedAt ? `${nm(o.verifiedBy)} · ${fmtDateTime(o.verifiedAt)}` : "—"]].map(([l, v]) => (
          <div key={l} className="card"><div className="detail-label">{l}</div><div className="text-sm font-semibold text-ink-strong">{v}</div></div>
        ))}
      </div>
      <LabResults id={o.id} status={o.status} rows={rows} notes={o.notes ?? ""}
        can={{ results: ctx.can("lab.results"), verify: ctx.can("lab.verify"), cancel: ctx.can("lab.order") || ctx.can("lab.results") }} />
      <p className="text-xs text-ink-muted">{t("lab.demoNote")}</p>
    </div>
  );
}
