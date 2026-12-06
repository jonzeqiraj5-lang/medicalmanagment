import { prisma } from "@/lib/db";
import type { Ctx } from "@/lib/auth/context";

export async function invoiceFormData(ctx: Ctx) {
  const [doctors, services] = await Promise.all([
    prisma.user.findMany({ where: { clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } }),
    prisma.service.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    doctors: doctors.map((d) => ({ id: d.id, name: `${d.title ?? ""} ${d.firstName} ${d.lastName}`.trim() })),
    services: services.map((s) => ({ id: s.id, code: s.code, name: s.name, price: s.price.toString(), departmentId: s.departmentId })),
    vat: { enabled: ctx.clinic.vatEnabled, rate: ctx.clinic.vatRate.toString() },
  };
}
