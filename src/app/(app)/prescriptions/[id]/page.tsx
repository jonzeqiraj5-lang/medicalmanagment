import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Pencil, UserRound, ClipboardList } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { audit } from "@/lib/audit";
import { PageHeader, Badge } from "@/components/ui";
import { rxFormData } from "@/lib/rxPage";
import { fmtDateTime } from "@/lib/format";
import { RxForm } from "../RxForm";
import { RxActions } from "./RxActions";

export const metadata = { title: "Receta" };

export default async function RxPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("prescriptions.read");
  const { t } = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const r = await prisma.prescription.findFirst({ where: { id, clinicId: ctx.clinicId }, include: { items: true, doctor: true, patient: { select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true, allergies: true } } } });
  if (!r) notFound();
  await audit(ctx, { action: "READ", entity: "Prescription", entityId: id, patientId: r.patientId });
  const isDoctor = ctx.user.role.key === "DOCTOR";
  const canEdit = r.status === "DRAFT" && ctx.can("prescriptions.write") && (!isDoctor || r.doctorId === ctx.userId);
  const canApprove = r.status === "DRAFT" && isDoctor && r.doctorId === ctx.userId && ctx.can("prescriptions.finalize");
  const dname = `${r.doctor.title ?? ""} ${r.doctor.firstName} ${r.doctor.lastName}`.trim();

  if (sp.edit === "1" && canEdit) {
    const data = await rxFormData(ctx);
    const s = (v: unknown) => (v == null ? "" : String(v));
    return (
      <div>
        <PageHeader title={`${t("common.edit")} · ${r.number}`} />
        <RxForm {...data} rxId={r.id} examinationId={r.examinationId} allergies={r.patient.allergies}
          patient={{ id: r.patient.id, code: r.patient.code, firstName: r.patient.firstName, lastName: r.patient.lastName, phone: r.patient.phone, birthDate: r.patient.birthDate?.toISOString() ?? null }}
          initial={{ doctorId: r.doctorId, notes: s(r.notes), items: r.items.map((i) => ({ medicationId: i.medicationId, medicationName: i.medicationName, form: s(i.form), strength: s(i.strength), dosage: i.dosage, frequency: i.frequency, route: i.route, durationDays: s(i.durationDays), quantity: s(i.quantity), instructions: s(i.instructions) })) }} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex items-center gap-3">{t("docs.prescription")} {r.number}<Badge value={r.status} label={t(`rx.status.${r.status}`)} /></span>}
        subtitle={`${fmtDateTime(r.createdAt)} · ${t("rx.physician")}: ${dname}`}
        actions={<>
          <Link className="btn-outline" href={`/patients/${r.patientId}`}><UserRound size={16} />{r.patient.firstName} {r.patient.lastName}</Link>
          {r.examinationId && <Link className="btn-outline" href={`/examinations/${r.examinationId}`}><ClipboardList size={16} />{t("rx.fromExam")}</Link>}
          <a className="btn-outline" href={`/api/pdf/prescription/${r.id}`} target="_blank" rel="noopener"><Printer size={16} />{t("rx.print")}</a>
          {canEdit && <Link className="btn-orange" href={`/prescriptions/${r.id}?edit=1`}><Pencil size={16} />{t("common.edit")}</Link>}
          <RxActions id={r.id} status={r.status} canApprove={canApprove} canCancel={canEdit} />
        </>}
      />
      {r.status === "DRAFT" && <p className="rounded-tile bg-orange-bg px-4 py-2 text-sm font-medium text-orange">{t("rx.draftNote")}</p>}
      {r.status === "FINALIZED" && <p className="rounded-tile bg-green-bg px-4 py-2 text-sm text-green">{t("rx.status.FINALIZED")} · {fmtDateTime(r.finalizedAt)} · {dname}</p>}
      {r.patient.allergies && <p className="rounded-tile bg-red-bg px-4 py-2 text-sm font-medium text-red-dark">{t("rx.allergyWarn")} {r.patient.allergies}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>#</th><th>{t("rx.medication")}</th><th>{t("rx.form")}</th><th>{t("rx.strength")}</th><th>{t("rx.dosage")}</th><th>{t("rx.frequency")}</th><th>{t("rx.route")}</th><th>{t("rx.duration")}</th><th>{t("rx.qty")}</th></tr></thead>
          <tbody>
            {r.items.map((i, n) => (
              <tr key={i.id}>
                <td>{n + 1}</td><td><b>{i.medicationName}</b>{i.instructions && <div className="text-xs text-ink-muted">{i.instructions}</div>}</td>
                <td>{i.form}</td><td>{i.strength}</td><td>{i.dosage}</td><td>{i.frequency}</td><td>{t(`rx.routes.${i.route}`)}</td><td>{i.durationDays ?? "—"}</td><td>{i.quantity ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.notes && <div className="card"><div className="detail-label">{t("common.notes")}</div><p className="whitespace-pre-wrap text-sm">{r.notes}</p></div>}
    </div>
  );
}
