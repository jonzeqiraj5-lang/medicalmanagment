import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { Departments } from "./Departments";

export const metadata = { title: "Departamentet" };

export default async function Page() {
  const ctx = await requirePage("admin.departments");
  const { t } = await getT();
  const rows = await prisma.department.findMany({ where: { clinicId: ctx.clinicId }, orderBy: [{ isActive: "desc" }, { nameSq: "asc" }], include: { _count: { select: { doctors: true, services: true } } } });
  return <Departments title={t("settings.departments")} rows={rows.map((d) => ({ id: d.id, code: d.code, nameSq: d.nameSq, nameEn: d.nameEn, description: d.description ?? "", color: d.color, isActive: d.isActive, doctors: d._count.doctors, services: d._count.services }))} />;
}
