"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Star, Trash2, Wand2, Save, CheckCircle2 } from "lucide-react";
import clsx from "clsx";
import { api, ApiError } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { Input, Select, Textarea, SubmitButton } from "@/components/ui";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { bmi as calcBmi, bmiCategory } from "@/lib/format";

export type TemplateOpt = { id: string; name: string; departmentId: string | null; defaults: Record<string, string>; customFields: { key: string; label: string; type: "text" | "number" | "select" | "textarea"; options?: string[] }[] };
type Dx = { icdCode: string | null; description: string; isPrimary: boolean };
export type ExamInitial = { [k: string]: string | Dx[] | Record<string, string> | undefined; diagnoses?: Dx[]; customValues?: Record<string, string> };

const TEXT = ["chiefComplaint", "presentIllness", "anamnesis", "previousIllnesses", "clinicalExam", "physicalExam", "differentialDiagnosis", "labRequestsNote", "diagnosticProcedures", "treatmentPlan", "recommendations"] as const;
const VITALS: { key: string; label: string; min: number; max: number; warn?: [number, number]; step?: string }[] = [
  { key: "bpSystolic", label: "exams.systolic", min: 40, max: 300, warn: [90, 140] },
  { key: "bpDiastolic", label: "exams.diastolic", min: 20, max: 200, warn: [60, 90] },
  { key: "heartRate", label: "exams.hr", min: 20, max: 300, warn: [50, 100] },
  { key: "respiratoryRate", label: "exams.rr", min: 4, max: 80, warn: [12, 20] },
  { key: "temperatureC", label: "exams.temp", min: 30, max: 45, warn: [35.5, 37.5], step: "0.1" },
  { key: "spo2", label: "exams.spo2", min: 40, max: 100, warn: [94, 100] },
  { key: "heightCm", label: "exams.height", min: 30, max: 250, step: "0.1" },
  { key: "weightKg", label: "exams.weight", min: 1, max: 400, step: "0.1" },
];

export function ExamForm({ examId, patient: patient0, appointmentId, doctors, departments, templates, initial, isDoctor, canFinalize }: {
  examId?: string; patient: PickedPatient | null; appointmentId?: string | null;
  doctors: { id: string; name: string }[]; departments: { id: string; name: string }[]; templates: TemplateOpt[];
  initial: ExamInitial; isDoctor: boolean; canFinalize: boolean;
}) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [patient, setPatient] = useState<PickedPatient | null>(patient0);
  const [f, setF] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(Object.entries(initial).filter(([, v]) => typeof v === "string")) } as Record<string, string>));
  const [custom, setCustom] = useState<Record<string, string>>(initial.customValues ?? {});
  const [dx, setDx] = useState<Dx[]>(initial.diagnoses ?? []);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<"" | "save" | "final">("");
  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const tpl = templates.find((x) => x.id === f.templateId);
  const bmiVal = calcBmi(Number(f.heightCm) || null, Number(f.weightKg) || null);
  const cat = bmiCategory(bmiVal);

  function applyTemplate(id: string) {
    const nt = templates.find((x) => x.id === id);
    setF((x) => {
      const n: Record<string, string> = { ...x, templateId: id };
      if (nt) {
        for (const [k, v] of Object.entries(nt.defaults ?? {})) if (!n[k]?.trim() && v) n[k] = v;
        if (nt.departmentId && !n.departmentId) n.departmentId = nt.departmentId;
      }
      return n;
    });
    if (nt && Object.keys(nt.defaults ?? {}).length) notify("info", t("exams.templateApplied"));
  }

  async function save(finalize = false) {
    if (finalize && !(await confirm(t("exams.finalizeConfirm")))) return;
    setBusy(finalize ? "final" : "save"); setErrors({});
    try {
      const examinedAt = f.examinedDate ? new Date(`${f.examinedDate}T${f.examinedTime || "00:00"}`).toISOString() : null;
      const payload = { ...f, examinedAt, patientId: patient?.id ?? "", appointmentId: appointmentId ?? f.appointmentId ?? null, customValues: custom, diagnoses: dx.filter((d) => d.description.trim()) };
      let id = examId;
      if (id) await api(`/api/examinations/${id}`, { method: "PUT", body: payload });
      else id = (await api<{ id: string }>("/api/examinations", { body: payload })).id;
      if (finalize) { await api(`/api/examinations/${id}/finalize`, { method: "POST" }); notify("success", t("exams.finalizedOk")); }
      else notify("success", t("common.saved"));
      router.push(`/examinations/${id}`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      fail(e);
    } finally { setBusy(""); }
  }

  const area = (k: (typeof TEXT)[number], label: string, rows = 3) => (
    <Textarea label={t(label)} value={f[k] ?? ""} onChange={set(k)} rows={rows} error={errors[k]} />
  );

  return (
    <div className="space-y-5">
      {/* ───── header ───── */}
      <div className="card grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="md:col-span-2"><PatientPicker value={patient} onChange={setPatient} required error={errors.patientId} disabled={!!examId} /></div>
        {!isDoctor && (
          <Select label={t("exams.examiner")} required value={f.doctorId ?? ""} onChange={set("doctorId")} error={errors.doctorId}>
            <option value="">{t("common.select")}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        )}
        <Select label={t("common.department")} value={f.departmentId ?? ""} onChange={set("departmentId")}>
          <option value="">—</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select label={t("exams.template")} value={f.templateId ?? ""} onChange={(e) => applyTemplate(e.target.value)}>
          <option value="">{t("exams.noTemplate")}</option>
          {templates.filter((x) => !f.departmentId || !x.departmentId || x.departmentId === f.departmentId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" label={t("exams.examinedAt")} value={f.examinedDate ?? ""} onChange={set("examinedDate")} />
          <Input type="time" label={t("common.time")} value={f.examinedTime ?? ""} onChange={set("examinedTime")} />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <section className="card space-y-4">
            <h2 className="card-title">{t("exams.anamnesis")}</h2>
            {area("chiefComplaint", "exams.chiefComplaint", 2)}
            {area("presentIllness", "exams.presentIllness")}
            {area("anamnesis", "exams.anamnesis")}
            {area("previousIllnesses", "exams.previousIllnesses", 2)}
          </section>
          <section className="card space-y-4">
            <h2 className="card-title">{t("exams.clinicalExam")}</h2>
            {area("clinicalExam", "exams.clinicalExam")}
            {area("physicalExam", "exams.physicalExam", 4)}
          </section>
          {tpl && tpl.customFields.length > 0 && (
            <section className="card">
              <h2 className="card-title mb-4">{t("exams.customFields")} · {tpl.name}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {tpl.customFields.map((cf) => cf.type === "select" ? (
                  <Select key={cf.key} label={cf.label} value={custom[cf.key] ?? ""} onChange={(e) => setCustom({ ...custom, [cf.key]: e.target.value })}>
                    <option value="">—</option>{cf.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                  </Select>
                ) : cf.type === "textarea" ? (
                  <Textarea key={cf.key} className="sm:col-span-2" label={cf.label} value={custom[cf.key] ?? ""} onChange={(e) => setCustom({ ...custom, [cf.key]: e.target.value })} />
                ) : (
                  <Input key={cf.key} type={cf.type === "number" ? "number" : "text"} label={cf.label} value={custom[cf.key] ?? ""} onChange={(e) => setCustom({ ...custom, [cf.key]: e.target.value })} />
                ))}
              </div>
            </section>
          )}
          <section className="card space-y-4">
            <h2 className="card-title">{t("exams.diagnosis")}</h2>
            <DiagnosisEditor value={dx} onChange={setDx} />
            {area("differentialDiagnosis", "exams.differential", 2)}
          </section>
          <section className="card space-y-4">
            <h2 className="card-title">{t("exams.treatment")}</h2>
            {area("labRequestsNote", "exams.labRequests", 2)}
            {area("diagnosticProcedures", "exams.procedures", 2)}
            {area("treatmentPlan", "exams.treatment")}
            {area("recommendations", "exams.recommendations")}
            <div className="max-w-xs"><Input type="date" label={t("exams.followUp")} value={f.followUpDate ?? ""} onChange={set("followUpDate")} error={errors.followUpDate} /></div>
          </section>
        </div>

        {/* ───── vitals sidebar ───── */}
        <aside className="space-y-5">
          <section className="card">
            <h2 className="card-title mb-4">{t("exams.vitals")}</h2>
            <div className="grid grid-cols-2 gap-3">
              {VITALS.map((v) => {
                const n = Number(f[v.key]);
                const warn = v.warn && f[v.key] && Number.isFinite(n) && (n < v.warn[0] || n > v.warn[1]);
                return (
                  <Input key={v.key} type="number" inputMode="decimal" step={v.step ?? "1"} min={v.min} max={v.max} label={t(v.label)}
                    value={f[v.key] ?? ""} onChange={set(v.key)} error={errors[v.key]}
                    className={clsx(warn && "[&_input]:border-orange [&_input]:text-orange")} hint={warn ? t("exams.vitalsAbnormal") : undefined} />
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between rounded-tile bg-primary-tint px-4 py-3">
              <span className="text-sm font-semibold text-teal-dark">{t("exams.bmi")}</span>
              <span className="text-right">
                <span className="text-lg font-bold text-ink-strong">{bmiVal ?? "—"}</span>
                {cat && <span className={clsx("ml-2 badge", cat === "normal" ? "bg-green-bg text-green" : cat === "under" ? "bg-evt-blue-bg text-evt-title" : cat === "over" ? "bg-orange-bg text-orange" : "bg-red-bg text-red-dark")}>{t(`exams.bmiCat.${cat}`)}</span>}
              </span>
            </div>
          </section>
          <div className="card sticky top-4 space-y-2">
            <SubmitButton busy={busy === "save"} disabled={!!busy} className="btn-outline w-full justify-center" onClick={() => save(false)}><Save size={16} />{t("exams.saveDraft")}</SubmitButton>
            {canFinalize && <SubmitButton busy={busy === "final"} disabled={!!busy} className="btn-primary w-full justify-center" onClick={() => save(true)}><CheckCircle2 size={16} />{t("common.finalize")}</SubmitButton>}
            <p className="text-xs text-ink-muted">{t("exams.finalizeConfirm")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ───── ICD-10 search + diagnosis list ───── */
function DiagnosisEditor({ value, onChange }: { value: Dx[]; onChange: (v: Dx[]) => void }) {
  const { t, locale } = useT();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ code: string; nameSq: string; nameEn: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [free, setFree] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!q.trim()) { setItems([]); return; }
    const id = setTimeout(() => api<{ items: typeof items }>(`/api/icd10?q=${encodeURIComponent(q)}`).then((r) => { setItems(r.items); setOpen(true); }).catch(() => setItems([])), 200);
    return () => clearTimeout(id);
  }, [q]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const add = (d: Dx) => { onChange([...value, { ...d, isPrimary: value.length === 0 }]); setQ(""); setOpen(false); };
  return (
    <div className="space-y-3">
      <div ref={box} className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-value" />
        <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => items.length && setOpen(true)} placeholder={t("exams.icdSearch")} aria-label={t("exams.icdSearch")} />
        {open && items.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-input border border-input-border bg-white shadow-dropdown">
            {items.map((c) => (
              <li key={c.code}>
                <button type="button" className="flex w-full gap-3 px-3 py-2 text-left text-sm hover:bg-primary-tint" onMouseDown={(e) => { e.preventDefault(); add({ icdCode: c.code, description: locale === "en" ? c.nameEn : c.nameSq, isPrimary: false }); }}>
                  <span className="w-14 shrink-0 font-semibold text-teal-dark">{c.code}</span><span>{locale === "en" ? c.nameEn : c.nameSq}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex gap-2">
        <input className="input" value={free} onChange={(e) => setFree(e.target.value)} placeholder={t("exams.freeText")} aria-label={t("exams.freeText")}
          onKeyDown={(e) => { if (e.key === "Enter" && free.trim()) { e.preventDefault(); add({ icdCode: null, description: free.trim(), isPrimary: false }); setFree(""); } }} />
        <button type="button" className="btn-outline shrink-0" disabled={!free.trim()} onClick={() => { add({ icdCode: null, description: free.trim(), isPrimary: false }); setFree(""); }}><Wand2 size={16} />{t("exams.addDiagnosis")}</button>
      </div>
      {value.length === 0 ? <p className="text-sm text-ink-muted">{t("exams.noDiagnosis")}</p> : (
        <ul className="divide-y divide-divider rounded-tile border border-divider">
          {value.map((d, i) => (
            <li key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-14 shrink-0 font-semibold text-teal-dark">{d.icdCode ?? "—"}</span>
              <input className="input flex-1 py-1" value={d.description} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} aria-label={t("exams.diagnosis")} />
              <button type="button" title={t("exams.primary")} onClick={() => onChange(value.map((x, j) => ({ ...x, isPrimary: j === i })))} className={d.isPrimary ? "text-orange" : "text-ink-value hover:text-orange"}><Star size={18} fill={d.isPrimary ? "currentColor" : "none"} /></button>
              <button type="button" aria-label={t("common.delete")} onClick={() => onChange(value.filter((_, j) => j !== i))} className="text-ink-value hover:text-red-dark"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
