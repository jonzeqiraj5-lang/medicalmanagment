"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Stethoscope, UserRound, XCircle } from "lucide-react";
import clsx from "clsx";
import { api, ApiError } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { Modal, Select, Input, Textarea, Checkbox, SubmitButton, Badge } from "@/components/ui";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { fmtDateTime } from "@/lib/format";
import type { Doctor, Option, Service } from "./Calendar";

export type Appt = {
  id: string; startsAt: string; endsAt: string; status: string; notes: string | null; cancelReason: string | null; reminderAt: string | null; reminderSent: boolean;
  doctorId: string; departmentId: string | null; serviceId: string | null; locationId: string | null; patientId: string;
  patient: { id: string; code: string; firstName: string; lastName: string; phone: string | null };
  doctor: { id: string; title: string | null; firstName: string; lastName: string };
  service: { id: string; name: string } | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

export function AppointmentModal({ appt, draft, doctors, departments, services, locations, slotMinutes, canWrite, canExam, onClose, onSaved }: {
  appt?: Appt; draft?: { doctorId?: string; start?: Date; patient?: PickedPatient | null };
  doctors: Doctor[]; departments: Option[]; services: Service[]; locations: Option[]; slotMinutes: number; canWrite: boolean; canExam: boolean;
  onClose: () => void; onSaved: () => void;
}) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const editing = !!appt;
  const locked = appt && ["COMPLETED", "CANCELLED", "NO_SHOW"].includes(appt.status);
  const readOnly = !canWrite || !!locked;
  const start0 = appt ? new Date(appt.startsAt) : draft?.start ?? nextSlot(slotMinutes);
  const [patient, setPatient] = useState<PickedPatient | null>(appt ? appt.patient : draft?.patient ?? null);
  const [f, setF] = useState({
    doctorId: appt?.doctorId ?? draft?.doctorId ?? "",
    departmentId: appt?.departmentId ?? "",
    serviceId: appt?.serviceId ?? "",
    locationId: appt?.locationId ?? (locations.length === 1 ? locations[0].id : ""),
    date: ymd(start0), time: hm(start0),
    durationMin: appt ? Math.round((new Date(appt.endsAt).getTime() - new Date(appt.startsAt).getTime()) / 60000) : slotMinutes,
    reminderHours: appt ? (appt.reminderAt ? Math.max(0, Math.round((new Date(appt.startsAt).getTime() - new Date(appt.reminderAt).getTime()) / 3600000)) : 0) : 24,
    notes: appt?.notes ?? "", force: false,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [busySlots, setBusySlots] = useState<{ s: number; e: number }[]>([]);

  const doctor = doctors.find((d) => d.id === f.doctorId);
  const deptDoctors = f.departmentId ? doctors.filter((d) => d.departmentIds.includes(f.departmentId)) : doctors;
  const deptServices = f.departmentId ? services.filter((s) => !s.departmentId || s.departmentId === f.departmentId) : services;

  // Availability: existing appointments of the chosen doctor on the chosen day.
  useEffect(() => {
    if (!f.doctorId || !f.date) { setBusySlots([]); return; }
    const [y, m, d] = f.date.split("-").map(Number);
    const from = new Date(y, m - 1, d), to = new Date(y, m - 1, d + 1);
    api<{ items: Appt[] }>(`/api/appointments?from=${from.toISOString()}&to=${to.toISOString()}&doctors=${f.doctorId}`)
      .then((r) => setBusySlots(r.items.filter((a) => a.id !== appt?.id).map((a) => { const s = new Date(a.startsAt), e = new Date(a.endsAt); return { s: s.getHours() * 60 + s.getMinutes(), e: e.getHours() * 60 + e.getMinutes() }; })))
      .catch(() => setBusySlots([]));
  }, [f.doctorId, f.date, appt?.id]);

  const freeSlots = useMemo(() => {
    if (!doctor || !f.date) return [];
    const [y, m, d] = f.date.split("-").map(Number);
    const wd = ((new Date(y, m - 1, d).getDay() + 6) % 7) + 1;
    const now = new Date();
    const isToday = ymd(now) === f.date;
    const out: string[] = [];
    for (const b of doctor.schedules.filter((s) => s.weekday === wd)) {
      for (let s = toMin(b.startTime); s + f.durationMin <= toMin(b.endTime); s += slotMinutes) {
        if (isToday && s <= now.getHours() * 60 + now.getMinutes()) continue;
        if (busySlots.some((x) => x.s < s + f.durationMin && x.e > s)) continue;
        out.push(`${pad(Math.floor(s / 60))}:${pad(s % 60)}`);
      }
    }
    return out;
  }, [doctor, f.date, f.durationMin, busySlots, slotMinutes]);

  async function save(force = f.force) {
    setBusy(true); setErrors({});
    try {
      const [y, m, d] = f.date.split("-").map(Number);
      const startsAt = new Date(y, m - 1, d, Number(f.time.slice(0, 2)), Number(f.time.slice(3, 5)));
      const payload = { ...f, force, patientId: patient?.id ?? "", startsAt: startsAt.toISOString() };
      if (editing) await api(`/api/appointments/${appt!.id}`, { method: "PUT", body: payload });
      else await api(`/api/appointments`, { body: payload });
      notify("success", t(editing ? "common.saved" : "appointments.created"));
      onSaved();
    } catch (e) {
      if (e instanceof ApiError && e.code === "appointments.outsideHours" && !force && (await confirm(t("appointments.forceAsk")))) { setBusy(false); return save(true); }
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      fail(e);
    } finally { setBusy(false); }
  }

  async function setStatus(status: string, cancelReason?: string) {
    setBusy(true);
    try {
      await api(`/api/appointments/${appt!.id}`, { method: "PATCH", body: { action: "status", status, cancelReason } });
      notify("success", t("common.saved"));
      onSaved();
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const title = editing ? t("appointments.edit") : t("appointments.new");
  return (
    <Modal open onClose={onClose} title={<span className="flex items-center gap-3">{title}{appt && <Badge value={appt.status} label={t(`appointments.status.${appt.status}`)} />}</span>} wide
      footer={readOnly ? <button className="btn-secondary" onClick={onClose}>{t("common.close")}</button> : <>
        <button className="btn-secondary" onClick={onClose}>{t("common.cancel")}</button>
        <SubmitButton busy={busy} onClick={() => save()}>{t("common.save")}</SubmitButton>
      </>}>
      {appt && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-tile bg-primary-tint p-3">
          <Link className="btn-outline btn-sm" href={`/patients/${appt.patientId}`}><UserRound size={14} />{t("appointments.openPatient")}</Link>
          {canExam && !["CANCELLED", "NO_SHOW"].includes(appt.status) && (
            <Link className="btn-primary btn-sm" href={`/examinations/new?appointmentId=${appt.id}&patientId=${appt.patientId}`}><Stethoscope size={14} />{t("appointments.startExam")}</Link>
          )}
          {canWrite && !locked && <>
            {(["CONFIRMED", "ARRIVED", "IN_PROGRESS", "COMPLETED", "NO_SHOW"] as const).filter((s) => s !== appt.status).map((s) => (
              <button key={s} disabled={busy} className="btn-secondary btn-sm" onClick={() => setStatus(s)}>{t(`appointments.status.${s}`)}</button>
            ))}
            <button disabled={busy} className="btn-danger btn-sm" onClick={() => setCancelling(true)}><XCircle size={14} />{t("appointments.cancelAppt")}</button>
          </>}
          {appt.status === "CANCELLED" && appt.cancelReason && <span className="text-sm text-red-dark">{t("appointments.cancelReason")}: {appt.cancelReason}</span>}
        </div>
      )}
      {cancelling && (
        <div className="mb-5 rounded-tile border border-red-bg p-3">
          <Textarea label={t("appointments.cancelReason")} required value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="mt-2 flex justify-end gap-2">
            <button className="btn-secondary btn-sm" onClick={() => setCancelling(false)}>{t("common.cancel")}</button>
            <button className="btn-danger btn-sm" disabled={!reason.trim() || busy} onClick={() => setStatus("CANCELLED", reason.trim())}>{t("appointments.cancelAppt")}</button>
          </div>
        </div>
      )}

      <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><PatientPicker value={patient} onChange={setPatient} required error={errors.patientId} disabled={readOnly || editing} /></div>
        <Select label={t("common.department")} value={f.departmentId} onChange={(e) => set("departmentId", e.target.value)}>
          <option value="">{t("common.all")}</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select label={t("common.doctor")} required value={f.doctorId} error={errors.doctorId} onChange={(e) => set("doctorId", e.target.value)}>
          <option value="">{t("common.select")}</option>
          {deptDoctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select label={t("appointments.service")} value={f.serviceId} onChange={(e) => {
          const s = services.find((x) => x.id === e.target.value);
          setF((x) => ({ ...x, serviceId: e.target.value, durationMin: s?.durationMin ?? x.durationMin }));
        }}>
          <option value="">—</option>
          {deptServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select label={t("appointments.location")} value={f.locationId} onChange={(e) => set("locationId", e.target.value)}>
          <option value="">—</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Input type="date" label={t("common.date")} required value={f.date} onChange={(e) => set("date", e.target.value)} error={errors.startsAt} />
          <Input type="time" label={t("appointments.start")} required step={300} value={f.time} onChange={(e) => set("time", e.target.value)} />
          <Input type="number" min={5} max={480} step={5} label={t("appointments.duration")} value={f.durationMin} onChange={(e) => set("durationMin", Number(e.target.value))} error={errors.durationMin} />
        </div>
        {!readOnly && doctor && (
          <div className="sm:col-span-2">
            <div className="label">{t("appointments.freeSlots")} · {doctor.short}</div>
            {freeSlots.length ? (
              <div className="flex max-h-24 flex-wrap gap-1.5 overflow-auto">
                {freeSlots.map((s) => (
                  <button type="button" key={s} onClick={() => set("time", s)} className={clsx("rounded-pill border px-2.5 py-0.5 text-xs font-medium", f.time === s ? "border-primary bg-primary text-white" : "border-primary-soft-border bg-primary-tint text-teal-dark hover:bg-primary-soft")}>{s}</button>
                ))}
              </div>
            ) : <p className="text-xs text-ink-muted">{t("appointments.noSlots")}</p>}
          </div>
        )}
        <Input type="number" min={0} max={168} label={t("appointments.reminderBefore")} value={f.reminderHours} onChange={(e) => set("reminderHours", Number(e.target.value))} hint={t("appointments.noConsent")} />
        <div className="flex items-end pb-2">{!readOnly && <Checkbox label={t("appointments.force")} checked={f.force} onChange={(e) => set("force", e.target.checked)} />}</div>
        <Textarea className="sm:col-span-2" label={t("common.notes")} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
        {appt?.reminderAt && <p className="text-xs text-ink-muted sm:col-span-2">{t("appointments.reminder")}: {fmtDateTime(appt.reminderAt)} · {appt.reminderSent ? t("appointments.sent") : t("appointments.pending")}</p>}
      </fieldset>
    </Modal>
  );
}

function nextSlot(slot: number) {
  const d = new Date();
  const m = Math.ceil((d.getHours() * 60 + d.getMinutes() + 1) / slot) * slot;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60);
}
