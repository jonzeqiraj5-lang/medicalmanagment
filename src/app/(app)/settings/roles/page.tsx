import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { Roles } from "./Roles";

export const metadata = { title: "Rolet" };

export default async function Page() {
  const ctx = await requirePage("admin.roles");
  const { t } = await getT();
  const roles = await prisma.role.findMany({ where: { clinicId: ctx.clinicId }, orderBy: [{ isSystem: "desc" }, { nameSq: "asc" }], include: { _count: { select: { users: true } } } });
  return <Roles title={t("settings.roles")} all={[...PERMISSIONS]} mine={ctx.isSuperAdmin ? [...PERMISSIONS] : [...ctx.permissions]}
    rows={roles.map((r) => ({ id: r.id, key: r.key, nameSq: r.nameSq, nameEn: r.nameEn, permissions: r.permissions, isSystem: r.isSystem, users: r._count.users }))} />;
}
