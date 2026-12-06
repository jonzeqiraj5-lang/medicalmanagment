import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { decryptText } from "@/lib/crypto";
import { PageHeader } from "@/components/ui";
import { PatientForm } from "../../PatientForm";

export default async function EditPatient({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("patients.write");
  const { t } = await getT();
  const { id } = await params;
  const p = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId } });
  if (!p) notFound();
  const s = (v: unknown) => (v == null ? "" : String(v));
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("patients.edit")} subtitle={`${p.code} · ${p.firstName} ${p.lastName}`} />
      <PatientForm
        id={p.id}
        initial={{
          firstName: p.firstName, lastName: p.lastName, parentName: s(p.parentName), personalNumber: s(decryptText(p.personalNumberEnc)),
          birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : "", gender: s(p.gender), address: s(p.address), city: s(p.city),
          phone: s(p.phone), email: s(p.email), occupation: s(p.occupation), bloodGroup: s(p.bloodGroup), allergies: s(p.allergies),
          chronicDiseases: s(p.chronicDiseases), medicalHistory: s(p.medicalHistory), familyHistory: s(p.familyHistory), surgicalHistory: s(p.surgicalHistory),
          medicationHistory: s(p.medicationHistory), heightCm: s(p.heightCm), weightKg: s(p.weightKg), notes: s(p.notes),
        }}
      />
    </div>
  );
}
