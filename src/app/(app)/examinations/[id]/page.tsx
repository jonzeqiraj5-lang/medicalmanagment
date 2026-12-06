import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Pencil, Pill, FlaskConical, FileText, UserRound } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { audit } from "@/lib/audit";
import { PageHeader, Badge } from "@/components/ui";
import { examFormData } from "@/lib/examPage";
import { fmtDateTime, fmtDate, isoDay, fmtTime, bmiCategory } from "@/lib/format";
import { ExamForm } from "../ExamForm";
import { ExamActions } from "./ExamActions";

export const metadata = { title: "Vizita" };

export default async function ExamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("exams.read");
  const { t, locale } = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const e = await prisma.examination.findFirst({
    where: { id, clinicId: ctx.clinicId },
    include: {
      patient: { select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true, allergies: true } },
      doctor: true, finalizedBy: true, department: true, template: true, diagnoses: { orderBy: { isPrimary: "desc" } },
      prescriptions: { select: { id: true, number: true, status: true } }, labOrders: { select: { id: true, number: true, status: true } },
    },
  });
  if (!e) notFound();
  await audit(ctx, { action: "READ", entity: "Examination", entityId: id, patientId: e.patientId });
  const isDoctor = ctx.user.role.key === "DOCTOR";
  const canEdit = e.status === "DRAFT" && ctx.can("exams.write") && (!isDoctor || e.doctorId === ctx.userId);
  const dname = (d: { title: string | null; firstName: string; lastName: string }) => `${d.title ?? ""} ${d.firstName} ${d.lastName}`.trim();

  if (sp.edit === "1" && canEdit) {
    const data = await examFormData(ctx);
    const s = (v: unknown) => (v == null ? "" : String(v));
    return (
      <div>
        <PageHeader title={t("exams.edit")} />
        <ExamForm {...data} examId={e.id} appointmentId={e.appointmentId}
          patient={{ id: e.patient.id, code: e.patient.code, firstName: e.patient.firstName, lastName: e.patient.lastName, phone: e.patient.phone, birthDate: e.patient.birthDate?.toISOString() ?? null }}
          initial={{
            doctorId: e.doctorId, departmentId: s(e.departmentId), templateId: s(e.templateId), examinedDate: isoDay(e.examinedAt), examinedTime: fmtTime(e.examinedAt),
            chiefComplaint: s(e.chiefComplaint), presentIllness: s(e.presentIllness), anamnesis: s(e.anamnesis), previousIllnesses: s(e.previousIllnesses),
            clinicalExam: s(e.clinicalExam), physicalExam: s(e.physicalExam), differentialDiagnosis: s(e.differentialDiagnosis), labRequestsNote: s(e.labRequestsNote),
            diagnosticProcedures: s(e.diagnosticProcedures), treatmentPlan: s(e.treatmentPlan), recommendations: s(e.recommendations),
            followUpDate: e.followUpDate ? isoDay(e.followUpDate) : "", bpSystolic: s(e.bpSystolic), bpDiastolic: s(e.bpDiastolic), heartRate: s(e.heartRate),
            respiratoryRate: s(e.respiratoryRate), temperatureC: s(e.temperatureC), spo2: s(e.spo2), heightCm: s(e.heightCm), weightKg: s(e.weightKg),
            customValues: Object.fromEntries(Object.entries((e.customValues ?? {}) as Record<string, unknown>).map(([k, v]) => [k, s(v)])),
            diagnoses: e.diagnoses.map((d) => ({ icdCode: d.icdCode, description: d.description, isPrimary: d.isPrimary })),
          }} />
      </div>
    );
  }

  const custom = ((e.template?.customFields ?? []) as { key: string; label: string }[]).map((f) => [f.label, (e.customValues as Record<string, unknown>)?.[f.key]] as const).filter(([, v]) => v != null && v !== "");
  const vit = [
    [t("exams.bp"), e.bpSystolic && e.bpDiastolic ? `${e.bpSystolic}/${e.bpDiastolic}` : null], [t("exams.hr"), e.heartRate], [t("exams.rr"), e.respiratoryRate],
    [t("exams.temp"), e.temperatureC?.toString()], [t("exams.spo2"), e.spo2], [t("exams.height"), e.heightCm?.toString()], [t("exams.weight"), e.weightKg?.toString()],
    [t("exams.bmi"), e.bmi ? `${e.bmi} · ${t(`exams.bmiCat.${bmiCategory(Number(e.bmi))}`)}` : null],
  ].filter(([, v]) => v != null && v !== "");
  const Block = ({ label, value }: { label: string; value: string | null }) => value ? <div><div className="detail-label">{label}</div><p className="whitespace-pre-wrap text-sm text-ink-strong">{value}</p></div> : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-3">{t("exams.report")}<Badge value={e.status} label={t(`exams.status.${e.status}`)} /></span>}
        subtitle={`${fmtDateTime(e.examinedAt)} · ${dname(e.doctor)}${e.department ? ` · ${locale === "en" ? e.department.nameEn : e.department.nameSq}` : ""}`}
        actions={<>
          <Link className="btn-outline" href={`/patients/${e.patientId}`}><UserRound size={16} />{e.patient.firstName} {e.patient.lastName}</Link>
          <a className="btn-outline" href={`/api/pdf/exam/${e.id}`} target="_blank" rel="noopener"><Printer size={16} />{t("exams.printReport")}</a>
          {canEdit && <Link className="btn-orange" href={`/examinations/${e.id}?edit=1`}><Pencil size={16} />{t("common.edit")}</Link>}
          <ExamActions id={e.id} status={e.status} canFinalize={isDoctor && e.doctorId === ctx.userId && ctx.can("exams.finalize")} canCancel={canEdit} />
        </>}
      />
      {e.status === "FINALIZED" && <p className="rounded-tile bg-green-bg px-4 py-2 text-sm text-green">{t("exams.locked")} {t("exams.finalizedBy")}: {e.finalizedBy ? dname(e.finalizedBy) : ""} · {fmtDateTime(e.finalizedAt)}</p>}

      <div className="flex flex-wrap gap-2">
        {ctx.can("prescriptions.write") && <Link className="btn-secondary btn-sm" href={`/prescriptions/new?examinationId=${e.id}&patientId=${e.patientId}`}><Pill size={14} />{t("exams.createRx")}</Link>}
        {ctx.can("lab.order") && <Link className="btn-secondary btn-sm" href={`/laboratory/new?examinationId=${e.id}&patientId=${e.patientId}`}><FlaskConical size={14} />{t("exams.createLab")}</Link>}
        {ctx.can("finance.invoice") && <Link className="btn-secondary btn-sm" href={`/finance/invoices/new?patientId=${e.patientId}&doctorId=${e.doctorId}&examinationId=${e.id}`}><FileText size={14} />{t("exams.createInvoice")}</Link>}
        {e.prescriptions.map((r) => <Link key={r.id} href={`/prescriptions/${r.id}`} className="badge bg-purple-bg text-purple">{r.number}</Link>)}
        {e.labOrders.map((l) => <Link key={l.id} href={`/laboratory/${l.id}`} className="badge bg-evt-blue-bg text-evt-title">{l.number}</Link>)}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          {e.patient.allergies && <p className="rounded-tile bg-red-bg px-4 py-2 text-sm font-medium text-red-dark">{t("patients.allergies")}: {e.patient.allergies}</p>}
          {(e.chiefComplaint || e.presentIllness || e.anamnesis || e.previousIllnesses) && <section className="card space-y-3">
            <h2 className="card-title">{t("exams.anamnesis")}</h2>
            <Block label={t("exams.chiefComplaint")} value={e.chiefComplaint} />
            <Block label={t("exams.presentIllness")} value={e.presentIllness} />
            <Block label={t("exams.anamnesis")} value={e.anamnesis} />
            <Block label={t("exams.previousIllnesses")} value={e.previousIllnesses} />
          </section>}
          {(e.clinicalExam || e.physicalExam || custom.length > 0) && <section className="card space-y-3">
            <h2 className="card-title">{t("exams.clinicalExam")}</h2>
            <Block label={t("exams.clinicalExam")} value={e.clinicalExam} />
            <Block label={t("exams.physicalExam")} value={e.physicalExam} />
            {custom.map(([l, v]) => <Block key={l} label={l} value={String(v)} />)}
          </section>}
          <section className="card space-y-3">
            <h2 className="card-title">{t("exams.diagnosis")}</h2>
            {e.diagnoses.length ? (
              <ul className="space-y-1">{e.diagnoses.map((d) => <li key={d.id} className="text-sm"><span className="mr-2 font-semibold text-teal-dark">{d.icdCode ?? "—"}</span>{d.description}{d.isPrimary && <span className="ml-2 badge bg-orange-bg text-orange">{t("exams.primary")}</span>}</li>)}</ul>
            ) : <p className="text-sm text-ink-muted">{t("exams.noDiagnosis")}</p>}
            <Block label={t("exams.differential")} value={e.differentialDiagnosis} />
          </section>
          {(e.labRequestsNote || e.diagnosticProcedures || e.treatmentPlan || e.recommendations || e.followUpDate) && <section className="card space-y-3">
            <h2 className="card-title">{t("exams.treatment")}</h2>
            <Block label={t("exams.labRequests")} value={e.labRequestsNote} />
            <Block label={t("exams.procedures")} value={e.diagnosticProcedures} />
            <Block label={t("exams.treatment")} value={e.treatmentPlan} />
            <Block label={t("exams.recommendations")} value={e.recommendations} />
            <Block label={t("exams.followUp")} value={e.followUpDate ? fmtDate(e.followUpDate) : null} />
          </section>}
        </div>
        <aside className="card h-fit">
          <h2 className="card-title mb-3">{t("exams.vitals")}</h2>
          {vit.length ? <dl className="divide-y divide-divider">{vit.map(([l, v]) => <div key={String(l)} className="flex justify-between py-2 text-sm"><dt className="text-ink-muted">{l}</dt><dd className="font-semibold text-ink-strong">{String(v)}</dd></div>)}</dl> : <p className="text-sm text-ink-muted">{t("common.noData")}</p>}
        </aside>
      </div>
    </div>
  );
}
