import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { rxFormData } from "@/lib/rxPage";
import { RxForm } from "../RxForm";

export const metadata = { title: "Recetë e re" };

export default async function NewRx({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("prescriptions.write");
  const { t } = await getT();
  const sp = await searchParams;
  const exam = sp.examinationId ? await prisma.examination.findFirst({ where: { id: sp.examinationId, clinicId: ctx.clinicId }, select: { id: true, patientId: true, doctorId: true } }) : null;
  const pid = exam?.patientId ?? sp.patientId;
  const p = pid ? await prisma.patient.findFirst({ where: { id: pid, clinicId: ctx.clinicId }, select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true, allergies: true } }) : null;
  const data = await rxFormData(ctx);
  return (
    <div>
      <PageHeader title={t("rx.new")} subtitle={exam ? t("rx.fromExam") : undefined} />
      <RxForm {...data} examinationId={exam?.id ?? null} allergies={p?.allergies}
        patient={p ? { id: p.id, code: p.code, firstName: p.firstName, lastName: p.lastName, phone: p.phone, birthDate: p.birthDate?.toISOString() ?? null } : null}
        initial={{ doctorId: data.isDoctor ? ctx.userId : exam?.doctorId ?? "" }} />
    </div>
  );
}
