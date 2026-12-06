"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { Modal, Input, Select, Checkbox, SubmitButton, Badge } from "@/components/ui";
import { fmtMoney } from "@/lib/format";

type R = { sex: string; ageMinYears: string; ageMaxYears: string; low: string; high: string; criticalLow: string; criticalHigh: string; text: string };
type Test = { id: string; code: string; name: string; category: string; unit: string; sampleType: string; price: string; departmentId: string; isActive: boolean; ranges: R[] };
const trimNum = (s: string) => (s === "" ? "" : String(Number(s)));

export function Catalog({ tests, departments, canEdit }: { tests: Test[]; departments: { id: string; name: string }[]; canEdit: boolean }) {
  const { t } = useT();
  const [edit, setEdit] = useState<Test | null>(null);
  const [q, setQ] = useState("");
  const shown = tests.filter((x) => !q || `${x.code} ${x.name} ${x.category}`.toLowerCase().includes(q.toLowerCase()));
  const sexL = (s: string) => (s === "M" ? t("patients.male") : s === "F" ? t("patients.female") : t("lab.bothSexes"));
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3">
        <input className="input max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("lab.searchTests")} aria-label={t("lab.searchTests")} />
        {canEdit && <button className="btn-primary" onClick={() => setEdit({ id: "", code: "", name: "", category: "", unit: "", sampleType: "Gjak", price: "0", departmentId: "", isActive: true, ranges: [] })}><Plus size={16} />{t("lab.newTest")}</button>}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>{t("common.code")}</th><th>{t("lab.test")}</th><th>{t("common.category")}</th><th>{t("lab.unit")}</th><th>{t("lab.sampleType")}</th><th>{t("lab.ranges")}</th><th className="text-right">{t("common.price")}</th><th /></tr></thead>
          <tbody>
            {shown.map((x) => (
              <tr key={x.id} className={x.isActive ? "" : "opacity-60"}>
                <td className="font-semibold">{x.code}</td><td>{x.name}{!x.isActive && <span className="ml-2"><Badge value="INACTIVE" label={t("common.inactive")} /></span>}</td><td>{x.category}</td><td>{x.unit}</td><td>{x.sampleType}</td>
                <td className="text-xs">{x.ranges.map((r, i) => <div key={i}>{sexL(r.sex)} {trimNum(r.ageMinYears)}–{trimNum(r.ageMaxYears)}: {r.text || `${trimNum(r.low)} – ${trimNum(r.high)}`}</div>)}</td>
                <td className="text-right">{fmtMoney(x.price)}</td>
                <td>{canEdit && <button className="btn-icon" aria-label={t("common.edit")} onClick={() => setEdit(x)}><Pencil size={16} /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <TestModal test={edit} departments={departments} onClose={() => setEdit(null)} />}
    </div>
  );
}

function TestModal({ test, departments, onClose }: { test: Test; departments: { id: string; name: string }[]; onClose: () => void }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [f, setF] = useState<Test>({ ...test, ranges: test.ranges.map((r) => ({ ...r, ageMinYears: trimNum(r.ageMinYears), ageMaxYears: trimNum(r.ageMaxYears), low: trimNum(r.low), high: trimNum(r.high), criticalLow: trimNum(r.criticalLow), criticalHigh: trimNum(r.criticalHigh) })) });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Test) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const setR = (i: number, k: keyof R, v: string) => setF({ ...f, ranges: f.ranges.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  async function save() {
    setBusy(true); setErrors({});
    try {
      const { id, ...body } = f;
      if (id) await api(`/api/lab/tests/${id}`, { method: "PUT", body });
      else await api("/api/lab/tests", { body });
      notify("success", t("common.saved")); onClose(); router.refresh();
    } catch (e) { if (e instanceof ApiError && e.fields) setErrors(e.fields); fail(e); } finally { setBusy(false); }
  }
  return (
    <Modal open wide onClose={onClose} title={f.id ? t("lab.editTest") : t("lab.newTest")} footer={<><button className="btn-secondary" onClick={onClose}>{t("common.cancel")}</button><SubmitButton busy={busy} onClick={save}>{t("common.save")}</SubmitButton></>}>
      <div className="grid gap-4 sm:grid-cols-4">
        <Input label={t("common.code")} required value={f.code} onChange={set("code")} error={errors.code} />
        <Input className="sm:col-span-2" label={t("common.name")} required value={f.name} onChange={set("name")} error={errors.name} />
        <Input label={t("common.category")} required value={f.category} onChange={set("category")} error={errors.category} />
        <Input label={t("lab.unit")} value={f.unit} onChange={set("unit")} />
        <Input label={t("lab.sampleType")} value={f.sampleType} onChange={set("sampleType")} />
        <Input label={`${t("common.price")} (€)`} inputMode="decimal" value={f.price} onChange={set("price")} error={errors.price} />
        <Select label={t("common.department")} value={f.departmentId} onChange={set("departmentId")}><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <div className="sm:col-span-4"><Checkbox label={t("common.active")} checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /></div>
      </div>
      <h3 className="section-title mb-2 mt-6">{t("lab.ranges")}</h3>
      <div className="space-y-2">
        {f.ranges.map((r, i) => (
          <div key={i} className="grid grid-cols-2 items-end gap-2 rounded-tile border border-divider p-2 sm:grid-cols-9">
            <Select label={t("lab.sex")} value={r.sex} onChange={(e) => setR(i, "sex", e.target.value)}><option value="">{t("lab.bothSexes")}</option><option value="M">{t("patients.male")}</option><option value="F">{t("patients.female")}</option></Select>
            <Input label={t("lab.ageMin")} inputMode="decimal" value={r.ageMinYears} onChange={(e) => setR(i, "ageMinYears", e.target.value)} />
            <Input label={t("lab.ageMax")} inputMode="decimal" value={r.ageMaxYears} onChange={(e) => setR(i, "ageMaxYears", e.target.value)} />
            <Input label={t("lab.low")} inputMode="decimal" value={r.low} onChange={(e) => setR(i, "low", e.target.value)} />
            <Input label={t("lab.high")} inputMode="decimal" value={r.high} onChange={(e) => setR(i, "high", e.target.value)} />
            <Input label={t("lab.critLow")} inputMode="decimal" value={r.criticalLow} onChange={(e) => setR(i, "criticalLow", e.target.value)} />
            <Input label={t("lab.critHigh")} inputMode="decimal" value={r.criticalHigh} onChange={(e) => setR(i, "criticalHigh", e.target.value)} />
            <Input label={t("lab.textRef")} value={r.text} onChange={(e) => setR(i, "text", e.target.value)} />
            <button className="btn-icon mb-1" aria-label={t("common.delete")} onClick={() => setF({ ...f, ranges: f.ranges.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
          </div>
        ))}
        {errors.ranges && <p className="field-error">{t("common.validation")}</p>}
        <button className="btn-outline btn-sm" onClick={() => setF({ ...f, ranges: [...f.ranges, { sex: "", ageMinYears: "0", ageMaxYears: "150", low: "", high: "", criticalLow: "", criticalHigh: "", text: "" }] })}><Plus size={14} />{t("lab.addRange")}</button>
      </div>
    </Modal>
  );
}
