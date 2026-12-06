import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError, type Ctx } from "@/lib/auth/context";
import { bmi } from "@/lib/format";
import type { examSchema } from "@/lib/validators";
import type { z } from "zod";

type ExamInput = z.output<typeof examSchema>;

/** Resolves the examining physician: doctors examine as themselves, other staff must name one. */
export async function resolveDoctor(ctx: Ctx, requested?: string | null) {
  if (ctx.user.role.key === "DOCTOR") return ctx.userId;
  if (!requested) throw new HttpError(400, "validation", { doctorId: ["required"] });
  const d = await prisma.user.findFirst({ where: { id: requested, clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true } });
  if (!d) throw new HttpError(400, "validation", { doctorId: ["invalid"] });
  return d.id;
}

export async function assertExamRefs(ctx: Ctx, d: ExamInput) {
  const [p, a, tpl, dep] = await Promise.all([
    prisma.patient.findFirst({ where: { id: d.patientId, clinicId: ctx.clinicId, isActive: true }, select: { id: true } }),
    d.appointmentId ? prisma.appointment.findFirst({ where: { id: d.appointmentId, clinicId: ctx.clinicId, patientId: d.patientId }, select: { id: true } }) : true,
    d.templateId ? prisma.examTemplate.findFirst({ where: { id: d.templateId, clinicId: ctx.clinicId }, select: { id: true } }) : true,
    d.departmentId ? prisma.department.findFirst({ where: { id: d.departmentId, clinicId: ctx.clinicId }, select: { id: true } }) : true,
  ]);
  if (!p) throw new HttpError(400, "validation", { patientId: ["invalid"] });
  if (!a) throw new HttpError(400, "validation", { appointmentId: ["invalid"] });
  if (!tpl) throw new HttpError(400, "validation", { templateId: ["invalid"] });
  if (!dep) throw new HttpError(400, "validation", { departmentId: ["invalid"] });
}

/** Maps validated input to columns (BMI computed server-side). */
export function examData(d: ExamInput): Omit<Prisma.ExaminationUncheckedCreateInput, "clinicId" | "patientId" | "doctorId"> {
  return {
    departmentId: d.departmentId, appointmentId: d.appointmentId, templateId: d.templateId,
    examinedAt: d.examinedAt ?? new Date(),
    chiefComplaint: d.chiefComplaint, anamnesis: d.anamnesis, presentIllness: d.presentIllness, previousIllnesses: d.previousIllnesses,
    clinicalExam: d.clinicalExam, physicalExam: d.physicalExam,
    bpSystolic: d.bpSystolic, bpDiastolic: d.bpDiastolic, heartRate: d.heartRate, respiratoryRate: d.respiratoryRate,
    temperatureC: d.temperatureC, spo2: d.spo2, heightCm: d.heightCm, weightKg: d.weightKg, bmi: bmi(d.heightCm, d.weightKg),
    differentialDiagnosis: d.differentialDiagnosis, labRequestsNote: d.labRequestsNote, diagnosticProcedures: d.diagnosticProcedures,
    treatmentPlan: d.treatmentPlan, recommendations: d.recommendations, followUpDate: d.followUpDate,
    customValues: d.customValues as Prisma.InputJsonValue,
  };
}

export async function diagnosesData(list: ExamInput["diagnoses"]) {
  const codes = list.map((x) => x.icdCode).filter(Boolean) as string[];
  const known = new Set((await prisma.icd10Code.findMany({ where: { code: { in: codes } }, select: { code: true } })).map((c) => c.code));
  let primarySet = false;
  return list.map((x, i) => {
    const isPrimary = !primarySet && (x.isPrimary || i === list.length - 1 && !list.some((y) => y.isPrimary)) ? (primarySet = true) : false;
    return { icdCode: x.icdCode && known.has(x.icdCode) ? x.icdCode : null, description: x.description, isPrimary };
  });
}
