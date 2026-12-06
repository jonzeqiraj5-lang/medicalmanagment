import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { Users } from "./Users";

export const metadata = { title: "Përdoruesit" };

export default async function Page() {
  const ctx = await requirePage("admin.users");
  const { t, locale } = await getT();
  const [users, roles, deps] = await Promise.all([
    prisma.user.findMany({ where: { clinicId: ctx.clinicId }, orderBy: [{ isActive: "desc" }, { lastName: "asc" }], include: { role: true, departments: { select: { id: true } }, schedules: true } }),
    prisma.role.findMany({ where: { clinicId: ctx.clinicId }, orderBy: [{ isSystem: "desc" }, { nameSq: "asc" }] }),
    prisma.department.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, orderBy: { nameSq: "asc" } }),
  ]);
  const now = Date.now();
  return (
    <Users
      title={t("settings.users")}
      me={ctx.userId}
      roles={roles.map((r) => ({ id: r.id, key: r.key, name: locale === "en" ? r.nameEn : r.nameSq }))}
      departments={deps.map((d) => ({ id: d.id, name: locale === "en" ? d.nameEn : d.nameSq }))}
      rows={users.map((u) => ({
        id: u.id, username: u.username, email: u.email ?? "", firstName: u.firstName, lastName: u.lastName, title: u.title ?? "", phone: u.phone ?? "",
        licenseNumber: u.licenseNumber ?? "", specialty: u.specialty ?? "", color: u.color, roleId: u.roleId, departmentIds: u.departments.map((d) => d.id),
        locale: (u.locale === "en" ? "en" : "sq") as "sq" | "en", isActive: u.isActive, schedule: u.schedules.map((s) => ({ weekday: s.weekday, startTime: s.startTime, endTime: s.endTime })),
        totpEnabled: u.totpEnabled, locked: !!u.lockedUntil && u.lockedUntil.getTime() > now, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, isSuperAdmin: u.isSuperAdmin,
      }))}
    />
  );
}
