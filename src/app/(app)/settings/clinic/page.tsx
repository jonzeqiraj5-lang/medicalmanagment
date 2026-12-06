import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { ClinicForm, LogoCard, LocationsCard, HoursCard } from "./ClinicClient";

export const metadata = { title: "Klinika" };

export default async function ClinicSettings() {
  const ctx = await requirePage("admin.settings");
  const { t } = await getT();
  const [c, locations, hours] = await Promise.all([
    prisma.clinic.findUniqueOrThrow({ where: { id: ctx.clinicId } }),
    prisma.location.findMany({ where: { clinicId: ctx.clinicId }, orderBy: { name: "asc" } }),
    prisma.workingHours.findMany({ where: { clinicId: ctx.clinicId, locationId: null }, orderBy: { weekday: "asc" } }),
  ]);
  const clinic = {
    name: c.name, legalName: c.legalName ?? "", businessNumber: c.businessNumber ?? "", fiscalNumber: c.fiscalNumber ?? "", vatNumber: c.vatNumber ?? "",
    address: c.address ?? "", city: c.city ?? "", phone: c.phone ?? "", email: c.email ?? "", website: c.website ?? "", bankName: c.bankName ?? "", bankAccount: c.bankAccount ?? "",
    defaultLocale: c.defaultLocale as "sq" | "en", vatEnabled: c.vatEnabled, vatRate: c.vatRate.toString(), invoicePrefix: c.invoicePrefix, invoiceFooter: c.invoiceFooter ?? "",
    sessionTimeoutMin: c.sessionTimeoutMin, retentionYears: c.retentionYears, require2fa: c.require2fa, slotMinutes: c.slotMinutes,
  };
  const days = [1, 2, 3, 4, 5, 6, 7].map((w) => {
    const h = hours.find((x) => x.weekday === w);
    return { weekday: w, openTime: h?.openTime ?? "08:00", closeTime: h?.closeTime ?? "16:00", isClosed: h ? h.isClosed : w === 7 };
  });
  return (
    <div className="space-y-5">
      <PageHeader title={t("settings.clinic")} />
      <ClinicForm initial={clinic} />
      <div className="grid gap-5 xl:grid-cols-2">
        <LogoCard hasLogo={!!c.logoPath} />
        <HoursCard initial={days} />
      </div>
      <LocationsCard rows={locations.map((l) => ({ id: l.id, name: l.name, address: l.address ?? "", city: l.city ?? "", phone: l.phone ?? "", isActive: l.isActive }))} />
    </div>
  );
}
