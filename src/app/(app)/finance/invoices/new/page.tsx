import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { invoiceFormData } from "@/lib/invoicePage";
import { isoDay } from "@/lib/format";
import { InvoiceForm, type Line } from "../InvoiceForm";

export const metadata = { title: "Faturë e re" };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("finance.invoice");
  const { t } = await getT();
  const sp = await searchParams;
  const data = await invoiceFormData(ctx);
  const p = sp.patientId ? await prisma.patient.findFirst({ where: { id: sp.patientId, clinicId: ctx.clinicId }, select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true } }) : null;
  // From a visit: pre-fill the service booked for that appointment.
  const items: Line[] = [];
  if (sp.examinationId) {
    const e = await prisma.examination.findFirst({ where: { id: sp.examinationId, clinicId: ctx.clinicId }, include: { appointment: { include: { service: true } } } });
    const s = e?.appointment?.service;
    if (s) items.push({ serviceId: s.id, description: s.name, quantity: "1", unitPrice: s.price.toString(), discountPct: "0", departmentId: s.departmentId ?? "" });
  }
  return (
    <div>
      <PageHeader title={t("finance.newInvoice")} />
      <InvoiceForm {...data} patient={p ? { id: p.id, code: p.code, firstName: p.firstName, lastName: p.lastName, phone: p.phone, birthDate: p.birthDate?.toISOString() ?? null } : null}
        initial={{ doctorId: sp.doctorId ?? (ctx.user.role.key === "DOCTOR" ? ctx.userId : ""), issueDate: isoDay(new Date()), items }} />
    </div>
  );
}
