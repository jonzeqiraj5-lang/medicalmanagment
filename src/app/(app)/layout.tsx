import { AppShell } from "@/components/AppShell";
import { requirePage } from "@/lib/auth/context";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePage();
  const u = ctx.user;
  const dept = u.departments.map((d) => (ctx.locale === "en" ? d.nameEn : d.nameSq)).join(", ");
  return (
    <AppShell
      user={{
        name: `${u.title ? u.title + " " : ""}${u.lastName}`,
        subtitle: dept || (ctx.locale === "en" ? u.role.nameEn : u.role.nameSq),
        initials: `${u.firstName[0] ?? ""}${u.lastName[0] ?? ""}`.toUpperCase(),
        permissions: [...ctx.permissions],
        clinicName: ctx.clinic.name,
      }}
    >
      {children}
    </AppShell>
  );
}
