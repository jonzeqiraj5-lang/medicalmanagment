"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Search, Save, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { Input, Select, Textarea, SubmitButton } from "@/components/ui";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { allergyConflict } from "@/lib/allergy";

type Med = { id: string; genericName: string; brandName: string | null; form: string; strength: string; route: string };
export type RxItem = { medicationId: string | null; medicationName: string; form: string; strength: string; dosage: string; frequency: string; route: string; durationDays: string; quantity: string; instructions: string };
const ROUTES = ["oral", "iv", "im", "sc", "topical", "inhal", "rectal", "ophth", "nasal", "sl"];
const FREQ = ["1 herë në ditë", "2 herë në ditë", "3 herë në ditë", "4 herë në ditë", "çdo 8 orë", "çdo 12 orë", "sipas nevojës", "para gjumit"];
const empty = (): RxItem => ({ medicationId: null, medicationName: "", form: "", strength: "", dosage: "", frequency: "", route: "oral", durationDays: "", quantity: "", instructions: "" });

export function RxForm({ rxId, patient: p0, allergies, examinationId, doctors, isDoctor, canApprove, initial }: {
  rxId?: string; patient: PickedPatient | null; allergies?: string | null; examinationId?: string | null; doctors: { id: string; name: string }[];
  isDoctor: boolean; canApprove: boolean; initial: { doctorId?: string; notes?: string; items?: RxItem[] };
}) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [patient, setPatient] = useState(p0);
  const [doctorId, setDoctorId] = useState(initial.doctorId ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [items, setItems] = useState<RxItem[]>(initial.items?.length ? initial.items : [empty()]);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState("");
  const upd = (i: number, patch: Partial<RxItem>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function save(approve: boolean) {
    if (approve && !(await confirm(t("rx.approveConfirm")))) return;
    setBusy(approve ? "approve" : "save"); setErrors({});
    try {
      const payload = { patientId: patient?.id ?? "", doctorId: doctorId || null, examinationId: examinationId ?? null, notes, items: items.filter((x) => x.medicationName.trim()) };
      let id = rxId;
      if (id) await api(`/api/prescriptions/${id}`, { method: "PUT", body: payload });
      else id = (await api<{ id: string }>("/api/prescriptions", { body: payload })).id;
      if (approve) { await api(`/api/prescriptions/${id}/finalize`, { method: "POST", body: { attest: true } }); notify("success", t("rx.approved")); }
      else notify("success", t("common.saved"));
      router.push(`/prescriptions/${id}`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      fail(e);
    } finally { setBusy(""); }
  }

  return (
    <div className="space-y-5">
      <div className="card grid gap-4 md:grid-cols-2">
        <PatientPicker value={patient} onChange={setPatient} required disabled={!!rxId} error={errors.patientId} />
        {!isDoctor && (
          <Select label={t("rx.physician")} required value={doctorId} onChange={(e) => setDoctorId(e.target.value)} error={errors.doctorId}>
            <option value="">{t("common.select")}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        )}
        {allergies && <p className="rounded-tile bg-red-bg px-4 py-2 text-sm font-medium text-red-dark md:col-span-2">{t("rx.allergyWarn")} {allergies}</p>}
      </div>

      {items.map((it, i) => (
        <div key={i} className="card">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="card-title">{i + 1}. {it.medicationName || t("rx.medication")}</h3>
            {items.length > 1 && <button type="button" className="text-ink-value hover:text-red-dark" aria-label={t("common.delete")} onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 size={18} /></button>}
          </div>
          {allergyConflict(allergies, it.medicationName) && <p role="alert" className="mb-3 rounded-tile border border-red bg-red-bg px-4 py-2 text-sm font-semibold text-red-dark">⚠ {t("rx.allergyConflict")}: {allergies}</p>}
          <div className="grid gap-4 md:grid-cols-6">
            <div className="md:col-span-3"><MedSearch value={it.medicationName} onText={(v) => upd(i, { medicationName: v, medicationId: null })}
              onPick={(m) => upd(i, { medicationId: m.id, medicationName: `${m.genericName}${m.brandName ? ` (${m.brandName})` : ""}`, form: m.form, strength: m.strength, route: m.route })} /></div>
            <Input label={t("rx.form")} value={it.form} onChange={(e) => upd(i, { form: e.target.value })} />
            <Input label={t("rx.strength")} value={it.strength} onChange={(e) => upd(i, { strength: e.target.value })} />
            <Select label={t("rx.route")} required value={it.route} onChange={(e) => upd(i, { route: e.target.value })}>
              {ROUTES.map((r) => <option key={r} value={r}>{t(`rx.routes.${r}`)}</option>)}
            </Select>
            <Input label={t("rx.dosage")} required placeholder="1 tabletë" value={it.dosage} onChange={(e) => upd(i, { dosage: e.target.value })} className="md:col-span-2" />
            <div className="md:col-span-2">
              <Input label={t("rx.frequency")} required list={`freq-${i}`} value={it.frequency} onChange={(e) => upd(i, { frequency: e.target.value })} />
              <datalist id={`freq-${i}`}>{FREQ.map((f) => <option key={f} value={f} />)}</datalist>
            </div>
            <Input type="number" min={1} max={365} label={t("rx.duration")} value={it.durationDays} onChange={(e) => upd(i, { durationDays: e.target.value })} />
            <Input label={t("rx.qty")} value={it.quantity} onChange={(e) => upd(i, { quantity: e.target.value })} />
            <Input label={t("rx.instructions")} value={it.instructions} onChange={(e) => upd(i, { instructions: e.target.value })} className="md:col-span-6" />
          </div>
        </div>
      ))}
      {errors.items && <p className="field-error">{t("rx.noItems")}</p>}
      <button type="button" className="btn-outline" onClick={() => setItems([...items, empty()])}><Plus size={16} />{t("rx.addItem")}</button>

      <div className="card space-y-4">
        <Textarea label={t("common.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p className="text-xs text-ink-muted">{t("rx.draftNote")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <SubmitButton className="btn-outline" busy={busy === "save"} disabled={!!busy} onClick={() => save(false)}><Save size={16} />{t("exams.saveDraft")}</SubmitButton>
          {canApprove && <SubmitButton busy={busy === "approve"} disabled={!!busy} onClick={() => save(true)}><ShieldCheck size={16} />{t("rx.approve")}</SubmitButton>}
        </div>
      </div>
    </div>
  );
}

function MedSearch({ value, onText, onPick }: { value: string; onText: (v: string) => void; onPick: (m: Med) => void }) {
  const { t } = useT();
  const [items, setItems] = useState<Med[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current || value.trim().length < 2) { setItems([]); return; }
    const id = setTimeout(() => api<{ items: Med[] }>(`/api/medications?q=${encodeURIComponent(value)}`).then((r) => { setItems(r.items); setOpen(true); }).catch(() => {}), 200);
    return () => clearTimeout(id);
  }, [value]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={box} className="relative">
      <label className="label">{t("rx.medication")}<span className="text-red-dark"> *</span></label>
      <Search size={16} className="pointer-events-none absolute left-3 top-[38px] text-ink-value" />
      <input className="input pl-9" value={value} placeholder={t("rx.searchMed")} aria-label={t("rx.medication")} onChange={(e) => { typed.current = true; onText(e.target.value); }} onFocus={() => items.length && setOpen(true)} />
      <p className="mt-1 text-xs text-ink-muted">{t("rx.catalogHint")}</p>
      {open && items.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-input border border-input-border bg-white shadow-dropdown">
          {items.map((m) => (
            <li key={m.id}>
              <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-primary-tint" onMouseDown={(e) => { e.preventDefault(); typed.current = false; onPick(m); setOpen(false); }}>
                <span className="font-semibold text-ink-strong">{m.genericName}</span>{m.brandName && <span className="text-ink-2"> · {m.brandName}</span>}
                <span className="block text-xs text-ink-muted">{m.form} · {m.strength} · {t(`rx.routes.${m.route}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
