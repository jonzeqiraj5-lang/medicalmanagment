import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { LabOrderForm } from "./LabOrderForm";

export const metadata = { title: "Kërkesë laboratorike" };

export default async function NewLab({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("lab.order");
  const { t } = await getT();
  const sp = await searchParams;
  const exam = sp.examinationId ? await prisma.examination.findFirst({ where: { id: sp.examinationId, clinicId: ctx.clinicId }, select: { id: true, patientId: true } }) : null;
  const pid = exam?.patientId ?? sp.patientId;
  const p = pid ? await prisma.patient.findFirst({ where: { id: pid, clinicId: ctx.clinicId }, select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true } }) : null;
  const tests = await prisma.labTest.findMany({ where: { clinicId: ctx.clinicId, isActive: true }, select: { id: true, code: true, name: true, category: true, unit: true, sampleType: true, price: true }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  return (
    <div>
      <PageHeader title={t("lab.newOrder")} />
      <LabOrderForm examinationId={exam?.id ?? null} canBill={ctx.can("finance.invoice")}
        patient={p ? { id: p.id, code: p.code, firstName: p.firstName, lastName: p.lastName, phone: p.phone, birthDate: p.birthDate?.toISOString() ?? null } : null}
        tests={tests.map((x) => ({ ...x, price: x.price.toString() }))} />
    </div>
  );
}
