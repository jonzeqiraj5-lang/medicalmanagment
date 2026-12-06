import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { SETTINGS_NAV } from "@/lib/settingsNav";
import { SettingsNav } from "./SettingsNav";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  const { t } = await getT();
  const items = SETTINGS_NAV.filter((i) => (i.perm === "super" ? ctx.isSuperAdmin : ctx.can(i.perm))).map((i) => ({ href: i.href, label: t(i.key) }));
  return (
    <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
      <SettingsNav items={items} title={t("settings.title")} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
