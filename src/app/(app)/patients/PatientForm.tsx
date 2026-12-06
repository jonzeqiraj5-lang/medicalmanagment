"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Input, Select, Textarea, SubmitButton } from "@/components/ui";
import { useT, useToast } from "@/components/providers";
import { api, ApiError } from "@/lib/client";

export type PatientFormValues = Record<string, string>;

const EMPTY: PatientFormValues = {
  firstName: "", lastName: "", parentName: "", personalNumber: "", birthDate: "", gender: "", address: "", city: "", phone: "", email: "",
  occupation: "", bloodGroup: "", allergies: "", chronicDiseases: "", medicalHistory: "", familyHistory: "", surgicalHistory: "", medicationHistory: "",
  heightCm: "", weightKg: "", notes: "",
};

export function PatientForm({ id, initial }: { id?: string; initial?: PatientFormValues }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [v, setV] = useState<PatientFormValues>({ ...EMPTY, ...initial });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const f = (k: string) => ({ name: k, value: v[k] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }), error: errors[k]?.map((m) => (m.includes(".") ? t(m) : m)) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const payload = { ...v, gender: v.gender || null };
      const r = id ? await api(`/api/patients/${id}`, { method: "PUT", body: payload }) : await api<{ id: string }>("/api/patients", { body: payload });
      notify("success", t("common.saved"));
      router.push(`/patients/${id ?? (r as { id: string }).id}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      fail(err);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="card">
        <h2 className="section-title mb-4">{t("patients.personalInfo")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Input label={t("patients.firstName")} required {...f("firstName")} />
          <Input label={t("patients.lastName")} required {...f("lastName")} />
          <Input label={t("patients.parentName")} {...f("parentName")} />
          <Input label={t("patients.personalNumber")} inputMode="numeric" {...f("personalNumber")} hint="🔒 AES-256" />
          <Input label={t("patients.birthDate")} type="date" {...f("birthDate")} />
          <Select label={t("patients.gender")} {...f("gender")}>
            <option value="">{t("common.select")}</option>
            <option value="F">{t("patients.female")}</option>
            <option value="M">{t("patients.male")}</option>
            <option value="O">{t("patients.other")}</option>
          </Select>
          <Input label={t("patients.occupation")} {...f("occupation")} />
        </div>
      </div>

      <div className="card">
        <h2 className="section-title mb-4">{t("patients.contact")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Input label={t("common.phone")} placeholder="+383 44 123 456" {...f("phone")} />
          <Input label={t("common.email")} type="email" {...f("email")} />
          <Input label={t("common.city")} {...f("city")} />
          <Input className="md:col-span-3" label={t("common.address")} {...f("address")} />
        </div>
      </div>

      <div className="card">
        <h2 className="section-title mb-4">{t("patients.medicalInfo")}</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <Select label={t("patients.bloodGroup")} {...f("bloodGroup")}>
            <option value="">{t("common.select")}</option>
            {["0+", "0-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((b) => <option key={b}>{b}</option>)}
          </Select>
          <Input label={t("patients.height")} type="number" step="0.1" {...f("heightCm")} />
          <Input label={t("patients.weight")} type="number" step="0.1" {...f("weightKg")} />
          <div />
          <Textarea className="md:col-span-2" label={t("patients.allergies")} {...f("allergies")} />
          <Textarea className="md:col-span-2" label={t("patients.chronic")} {...f("chronicDiseases")} />
          <Textarea className="md:col-span-2" label={t("patients.history")} {...f("medicalHistory")} />
          <Textarea className="md:col-span-2" label={t("patients.family")} {...f("familyHistory")} />
          <Textarea className="md:col-span-2" label={t("patients.surgical")} {...f("surgicalHistory")} />
          <Textarea className="md:col-span-2" label={t("patients.medications")} {...f("medicationHistory")} />
          <Textarea className="md:col-span-4" label={t("common.notes")} {...f("notes")} />
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Link href={id ? `/patients/${id}` : "/patients"} className="btn-secondary">{t("common.cancel")}</Link>
        <SubmitButton busy={busy}>{t("common.save")}</SubmitButton>
      </div>
    </form>
  );
}
