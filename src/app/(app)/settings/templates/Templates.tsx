"use client";

import { useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useConfirm } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { PageHeader, Input, Select, Textarea, Checkbox, SubmitButton, Modal, Badge } from "@/components/ui";

const KEYS: [string, string][] = [["chiefComplaint", "exams.chiefComplaint"], ["anamnesis", "exams.anamnesis"], ["presentIllness", "exams.presentIllness"], ["previousIllnesses", "exams.previousIllnesses"],
  ["clinicalExam", "exams.clinicalExam"], ["physicalExam", "exams.physicalExam"], ["differentialDiagnosis", "exams.differential"], ["diagnosticProcedures", "exams.procedures"], ["treatmentPlan", "exams.treatment"], ["recommendations", "exams.recommendations"]];
type Field = { key: string; label: string; type: "text" | "number" | "select" | "textarea"; options?: string[] };
export type Tpl = { id?: string; name: string; description: string; departmentId: string; isActive: boolean; defaults: Record<string, string>; customFields: Field[]; used?: number };

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ë/g, "e").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "f_$1").slice(0, 40) || "fusha";

export function Templates({ title, rows, departments }: { title: string; rows: Tpl[]; departments: { id: string; name: string }[] }) {
  const { t } = useT();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<Tpl | null>(null);
  const { busy, errors, run } = useSaver();
  const depName = new Map(departments.map((d) => [d.id, d.name]));
  const setField = (i: number, p: Partial<Field>) => edit && setEdit({ ...edit, customFields: edit.customFields.map((f, j) => (i === j ? { ...f, ...p } : f)) });
  return (
    <div>
      <PageHeader title={title} actions={<button className="btn-primary" onClick={() => setEdit({ name: "", description: "", departmentId: "", isActive: true, defaults: {}, customFields: [] })}><Plus size={16} />{t("templates.new")}</button>} />
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((r) => (
          <div key={r.id} className={`card ${r.isActive ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-ink-strong">{r.name}</div>
                <div className="text-xs text-ink-muted">{depName.get(r.departmentId) ?? t("settings.allDepartments")} · {r.customFields.length} {t("templates.fields").toLowerCase()} · {t("settings.usedTimes", { n: r.used ?? 0 })}</div>
                {r.description && <p className="mt-1 text-sm">{r.description}</p>}
              </div>
              <div className="flex shrink-0 gap-1">
                {!r.isActive && <Badge value="INACTIVE" label={t("common.inactive")} />}
                <button className="btn-icon" aria-label={t("common.edit")} onClick={() => setEdit(r)}><Pencil size={16} /></button>
                <button className="btn-icon text-red-dark" aria-label={t("common.delete")} onClick={async () => { if (await confirm(t("settings.templateDelete"), { danger: true })) run(() => api(`/api/exam-templates/${r.id}`, { method: "DELETE" })); }}><Trash2 size={16} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {edit && (
        <Modal wide open onClose={() => setEdit(null)} title={edit.id ? t("common.edit") : t("templates.new")} footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} onClick={() => run(() => api(edit.id ? `/api/exam-templates/${edit.id}` : "/api/exam-templates", { method: edit.id ? "PUT" : "POST", body: { ...edit, departmentId: edit.departmentId || null } }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t("common.name")} required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errors.name} />
            <Select label={t("common.department")} value={edit.departmentId} onChange={(e) => setEdit({ ...edit, departmentId: e.target.value })}><option value="">{t("settings.allDepartments")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
            <Input className="sm:col-span-2" label={t("common.description")} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            <h3 className="font-semibold text-teal-dark sm:col-span-2">{t("templates.defaults")}</h3>
            {KEYS.map(([k, lk]) => <Textarea key={k} rows={2} label={t(lk)} value={edit.defaults[k] ?? ""} onChange={(e) => setEdit({ ...edit, defaults: { ...edit.defaults, [k]: e.target.value } })} />)}
            <div className="flex items-center justify-between sm:col-span-2">
              <h3 className="font-semibold text-teal-dark">{t("templates.fields")}</h3>
              <button className="btn-secondary btn-sm" onClick={() => setEdit({ ...edit, customFields: [...edit.customFields, { key: `fusha_${edit.customFields.length + 1}`, label: "", type: "text" }] })}><Plus size={14} />{t("common.add")}</button>
            </div>
            {edit.customFields.map((f, i) => (
              <div key={i} className="grid gap-2 rounded-tile bg-page p-3 sm:col-span-2 sm:grid-cols-[1fr_140px_1fr_auto]">
                <Input label={t("templates.fieldLabel")} value={f.label} onChange={(e) => setField(i, { label: e.target.value, key: f.key.startsWith("fusha_") || !f.key ? slug(e.target.value) : f.key })} />
                <Select label={t("templates.fieldType")} value={f.type} onChange={(e) => setField(i, { type: e.target.value as Field["type"] })}>
                  {["text", "number", "textarea", "select"].map((x) => <option key={x} value={x}>{t(`settings.fieldTypes.${x}`)}</option>)}
                </Select>
                {f.type === "select" ? <Input label={t("settings.options")} hint={t("settings.optionsHint")} value={(f.options ?? []).join(", ")} onChange={(e) => setField(i, { options: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /> : <div className="text-xs text-ink-muted sm:self-end sm:pb-3">{f.key}</div>}
                <button className="btn-icon self-end text-red-dark" aria-label={t("common.delete")} onClick={() => setEdit({ ...edit, customFields: edit.customFields.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
              </div>
            ))}
            {errors.customFields && <p className="text-xs text-red-dark sm:col-span-2">{t("common.validation")}</p>}
            <Checkbox label={t("common.active")} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
          </div>
        </Modal>
      )}
    </div>
  );
}
