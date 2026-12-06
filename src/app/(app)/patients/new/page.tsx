import { requirePage } from "@/lib/auth/context";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { PatientForm } from "../PatientForm";

export const metadata = { title: "Pacient i ri" };

export default async function NewPatient() {
  await requirePage("patients.write");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("patients.new")} subtitle={`${t("patients.code")}: auto`} />
      <PatientForm />
    </div>
  );
}
