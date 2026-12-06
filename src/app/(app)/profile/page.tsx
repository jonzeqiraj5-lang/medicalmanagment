import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCtx } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ProfileForm, PasswordCard, TwoFactorCard, ClinicSwitcher } from "./ProfileClient";

export const metadata = { title: "Profili im" };

export default async function Profile({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const [u, sessions, clinics] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: ctx.userId }, include: { role: true, departments: true } }),
    prisma.session.findMany({ where: { userId: ctx.userId, mfaPending: false }, orderBy: { lastSeenAt: "desc" }, take: 10, select: { id: true, ip: true, userAgent: true, lastSeenAt: true } }),
    ctx.isSuperAdmin ? prisma.clinic.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, city: true } }) : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title={t("nav.profile")} subtitle={`${u.title ? u.title + " " : ""}${u.firstName} ${u.lastName} · ${locale === "en" ? u.role.nameEn : u.role.nameSq}`} />
      {sp.mfa === "required" && !u.totpEnabled && <div role="alert" className="rounded-tile border border-orange bg-orange-bg px-4 py-3 text-sm text-orange">{t("auth.mfaRequired")}</div>}
      <div className="grid gap-5 xl:grid-cols-2">
        <ProfileForm initial={{ phone: u.phone ?? "", email: u.email ?? "" }} username={u.username} locale={locale} departments={u.departments.map((d) => (locale === "en" ? d.nameEn : d.nameSq)).join(", ")} lastLogin={u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "—"} />
        <TwoFactorCard enabled={u.totpEnabled} required={ctx.clinic.require2fa} />
        <PasswordCard changedAt={fmtDateTime(u.passwordChangedAt)} />
        <div className="card">
          <h2 className="card-title mb-3">{t("settings.sessions")}</h2>
          <ul className="divide-y divide-divider text-sm">
            {sessions.map((s) => <li key={s.id} className="py-2"><div className="truncate">{s.userAgent ?? "—"}</div><div className="text-xs text-ink-muted">{s.ip} · {fmtDateTime(s.lastSeenAt)}</div></li>)}
          </ul>
          <p className="mt-2 text-xs text-ink-muted">{t("settings.sessionsNote")}</p>
        </div>
        {ctx.isSuperAdmin && <ClinicSwitcher clinics={clinics.map((c) => ({ id: c.id, name: `${c.name}${c.city ? ` · ${c.city}` : ""}` }))} current={ctx.clinicId} />}
      </div>
    </div>
  );
}
