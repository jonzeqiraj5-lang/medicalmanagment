"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, CalendarPlus, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { Modal, Select, Input, Textarea, SubmitButton, Badge, Empty, Spinner } from "@/components/ui";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { fmtDay, fmtDate } from "@/lib/format";
import type { Doctor, Option } from "./Calendar";

type Entry = {
  id: string; priority: number; preferredDate: string | null; notes: string | null; createdAt: string; doctorId: string | null;
  patient: PickedPatient; doctor: { title: string | null; lastName: string } | null; department: { nameSq: string; nameEn: string } | null;
};

export function WaitingList({ doctors, departments, canWrite, onSchedule }: { doctors: Doctor[]; departments: Option[]; canWrite: boolean; onSchedule: (e: Entry) => void }) {
  const { t, locale } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const [items, setItems] = useState<Entry[] | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => api<{ items: Entry[] }>("/api/waiting-list").then((r) => setItems(r.items)).catch(fail), [fail]);
  useEffect(() => { load(); }, [load]);

  async function remove(id: string) {
    if (!(await confirm(t("common.confirm"), { danger: true }))) return;
    try { await api(`/api/waiting-list/${id}`, { method: "DELETE" }); notify("success", t("common.deleted")); load(); } catch (e) { fail(e); }
  }

  return (
    <div>
      {canWrite && <div className="mb-4"><button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} />{t("appointments.addToWaiting")}</button></div>}
      {!items ? <Spinner /> : !items.length ? <Empty /> : (
        <div className="rows">
          <div className="rows-head hidden grid-cols-[2fr_1fr_1.5fr_1fr_1fr_auto] gap-3 md:grid">
            <span>{t("common.patient")}</span><span>{t("appointments.priority")}</span><span>{t("common.doctor")} / {t("common.department")}</span>
            <span>{t("appointments.preferredDate")}</span><span>{t("common.createdAt")}</span><span />
          </div>
          {items.map((e) => (
            <div key={e.id} className="row-card grid items-center gap-3 md:grid-cols-[2fr_1fr_1.5fr_1fr_1fr_auto]">
              <div><div className="font-semibold">{e.patient.firstName} {e.patient.lastName}</div><div className="text-xs opacity-80">{e.patient.code}{e.patient.phone ? ` · ${e.patient.phone}` : ""}</div>{e.notes && <div className="text-xs opacity-80">{e.notes}</div>}</div>
              <div><Badge value={e.priority === 2 ? "CANCELLED" : e.priority === 1 ? "WAITING" : "SCHEDULED"} label={t(`appointments.priorities.${e.priority}`)} /></div>
              <div className="text-sm">{e.doctor ? `${e.doctor.title ?? ""} ${e.doctor.lastName}` : "—"}{e.department ? ` · ${locale === "en" ? e.department.nameEn : e.department.nameSq}` : ""}</div>
              <div className="text-sm">{e.preferredDate ? fmtDay(e.preferredDate) : "—"}</div>
              <div className="text-sm">{fmtDate(e.createdAt)}</div>
              {canWrite && <div className="flex gap-1">
                <button className="btn-primary btn-sm" onClick={() => onSchedule(e)}><CalendarPlus size={14} />{t("appointments.schedule")}</button>
                <button className="btn-icon" aria-label={t("appointments.remove")} onClick={() => remove(e.id)}><Trash2 size={16} /></button>
              </div>}
            </div>
          ))}
        </div>
      )}
      {adding && <AddEntry doctors={doctors} departments={departments} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); notify("success", t("appointments.entryAdded")); load(); }} />}
    </div>
  );
}

function AddEntry({ doctors, departments, onClose, onSaved }: { doctors: Doctor[]; departments: Option[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useT();
  const { fail } = useToast();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [f, setF] = useState({ doctorId: "", departmentId: "", preferredDate: "", priority: 0, notes: "" });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await api("/api/waiting-list", { body: { ...f, patientId: patient?.id ?? "" } }); onSaved(); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={t("appointments.addToWaiting")} footer={<><button className="btn-secondary" onClick={onClose}>{t("common.cancel")}</button><SubmitButton busy={busy} disabled={!patient} onClick={save}>{t("common.save")}</SubmitButton></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><PatientPicker value={patient} onChange={setPatient} required /></div>
        <Select label={t("common.department")} value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>
          <option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select label={t("common.doctor")} value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })}>
          <option value="">—</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Input type="date" label={t("appointments.preferredDate")} value={f.preferredDate} onChange={(e) => setF({ ...f, preferredDate: e.target.value })} />
        <Select label={t("appointments.priority")} value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) })}>
          {[0, 1, 2].map((p) => <option key={p} value={p}>{t(`appointments.priorities.${p}`)}</option>)}
        </Select>
        <Textarea className="sm:col-span-2" label={t("common.notes")} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </div>
    </Modal>
  );
}
