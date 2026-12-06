import { prisma } from "@/lib/db";
import type { Ctx } from "@/lib/auth/context";
import type { TemplateOpt } from "@/app/(app)/examinations/ExamForm";

/** Reference data for the examination editor. */
export async function examFormData(ctx: Ctx) {
  const [doctors, departments, templates] = await Promise.all([
    prisma.user.findMany({ where: { clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, select: { id: true, nameSq: true, nameEn: true }, orderBy: { nameSq: "asc" } }),
    prisma.examTemplate.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    doctors: doctors.map((d) => ({ id: d.id, name: `${d.title ?? ""} ${d.firstName} ${d.lastName}`.trim() })),
    departments: departments.map((d) => ({ id: d.id, name: ctx.locale === "en" ? d.nameEn : d.nameSq })),
    templates: templates.map((x) => ({ id: x.id, name: x.name, departmentId: x.departmentId, defaults: (x.defaults ?? {}) as Record<string, string>, customFields: (x.customFields ?? []) as TemplateOpt["customFields"] })),
    isDoctor: ctx.user.role.key === "DOCTOR",
    canFinalize: ctx.user.role.key === "DOCTOR" && ctx.can("exams.finalize"),
  };
}
