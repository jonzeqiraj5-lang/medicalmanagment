import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export default async function Forbidden() {
  const { t } = await getT();
  return (
    <div className="card mx-auto mt-10 max-w-md text-center">
      <ShieldAlert className="mx-auto mb-3 text-red" size={40} />
      <p className="mb-4 text-ink">{t("app.forbidden")}</p>
      <Link href="/dashboard" className="btn-primary">{t("app.back")}</Link>
    </div>
  );
}
