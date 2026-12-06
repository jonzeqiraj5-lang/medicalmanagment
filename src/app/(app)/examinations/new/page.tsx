import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { examFormData } from "@/lib/examPage";
import { isoDay, fmtTime } from "@/lib/format";
import { ExamForm } from "../ExamForm";

export const metadata = { title: "Shto Vizitë" };

export default async function NewExam({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("exams.write");
  const { t } = await getT();
  const sp = await searchParams;
  const data = await examFormData(ctx);
  const appt = sp.appointmentId ? await prisma.appointment.findFirst({ where: { id: sp.appointmentId, clinicId: ctx.clinicId } }) : null;
  const patientId = appt?.patientId ?? sp.patientId;
  const patient = patientId ? await prisma.patient.findFirst({ where: { id: patientId, clinicId: ctx.clinicId }, select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true, heightCm: true, weightKg: true } }) : null;
  const now = new Date();
  // Department default: appointment department, else the doctor's first department.
  const myDept = data.isDoctor ? (await prisma.user.findUnique({ where: { id: ctx.userId }, select: { departments: { select: { id: true }, take: 1 } } }))?.departments[0]?.id : undefined;
  const initial = {
    doctorId: appt?.doctorId ?? (data.isDoctor ? ctx.userId : ""),
    departmentId: appt?.departmentId ?? myDept ?? "",
    examinedDate: isoDay(now), examinedTime: fmtTime(now),
    heightCm: patient?.heightCm ? String(patient.heightCm) : "", weightKg: patient?.weightKg ? String(patient.weightKg) : "",
  };
  return (
    <div>
      <PageHeader title={t("exams.new")} />
      <ExamForm {...data} patient={patient ? { id: patient.id, code: patient.code, firstName: patient.firstName, lastName: patient.lastName, phone: patient.phone, birthDate: patient.birthDate?.toISOString() ?? null } : null} appointmentId={appt?.id ?? null} initial={initial} />
    </div>
  );
}
