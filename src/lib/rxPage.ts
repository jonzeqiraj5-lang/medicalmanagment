import { prisma } from "@/lib/db";
import type { Ctx } from "@/lib/auth/context";

export async function rxFormData(ctx: Ctx) {
  const doctors = await prisma.user.findMany({ where: { clinicId: ctx.clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true, title: true, firstName: true, lastName: true }, orderBy: { lastName: "asc" } });
  return {
    doctors: doctors.map((d) => ({ id: d.id, name: `${d.title ?? ""} ${d.firstName} ${d.lastName}`.trim() })),
    isDoctor: ctx.user.role.key === "DOCTOR",
    canApprove: ctx.user.role.key === "DOCTOR" && ctx.can("prescriptions.finalize"),
  };
}
