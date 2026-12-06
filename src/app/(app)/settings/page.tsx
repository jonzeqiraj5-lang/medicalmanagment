import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth/context";
import { SETTINGS_NAV } from "@/lib/settingsNav";

/** /settings opens the first section the user may manage. */
export default async function SettingsIndex() {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  const first = SETTINGS_NAV.find((i) => (i.perm === "super" ? ctx.isSuperAdmin : ctx.can(i.perm)));
  redirect(first?.href ?? "/profile");
}
