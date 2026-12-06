"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, FilePlus2, Pill, FlaskConical, FileText, FileBadge, Send, UserX, UserCheck, EraserIcon, Upload, Trash2, Download, Camera, Plus } from "lucide-react";
import { Modal, Input, Select, Textarea, SubmitButton, Badge } from "@/components/ui";
import { useT, useToast, useConfirm } from "@/components/providers";
import { api } from "@/lib/client";

type Opt = { id: string; name: string };

export function PatientActions({ patient, perms, departments, doctors, isDoctor }: { patient: { id: string; name: string; isActive: boolean; anonymized: boolean }; perms: string[]; departments: Opt[]; doctors: Opt[]; isDoctor: boolean }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const can = (p: string) => perms.includes(p);
  const [modal, setModal] = useState<"cert" | "ref" | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  async function issue(kind: "cert" | "ref") {
    setBusy(true);
    try {
      const r = await api<{ id: string }>(kind === "cert" ? "/api/certificates" : "/api/referrals", { body: { ...form, patientId: patient.id, doctorId: form.doctorId || undefined } });
      notify("success", t("common.saved"));
      window.open(`/api/pdf/${kind === "cert" ? "certificate" : "referral"}/${r.id}`, "_blank");
      setModal(null);
      setForm({});
      router.refresh();
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function toggleActive() {
    if (!(await confirm(t("common.confirm"), { danger: true }))) return;
    try { await api(`/api/patients/${patient.id}`, { method: "PATCH", body: { isActive: !patient.isActive } }); router.refresh(); } catch (e) { fail(e); }
  }
  async function anonymize() {
    if (!(await confirm(t("patients.anonymizeConfirm"), { danger: true }))) return;
    try { await api(`/api/patients/${patient.id}/anonymize`, { method: "POST" }); notify("success", t("common.saved")); router.refresh(); } catch (e) { fail(e); }
  }

  const btn = "btn-outline btn-sm";
  return (
    <div className="mb-5 flex flex-wrap gap-2 no-print">
      {can("appointments.write") && <Link className={btn} href={`/appointments?new=1&patientId=${patient.id}`}><CalendarPlus size={14} />{t("dashboard.newAppointment")}</Link>}
      {can("exams.write") && <Link className={btn} href={`/examinations/new?patientId=${patient.id}`}><FilePlus2 size={14} />{t("exams.new")}</Link>}
      {can("prescriptions.write") && <Link className={btn} href={`/prescriptions/new?patientId=${patient.id}`}><Pill size={14} />{t("rx.new")}</Link>}
      {can("lab.order") && <Link className={btn} href={`/laboratory/new?patientId=${patient.id}`}><FlaskConical size={14} />{t("lab.newOrder")}</Link>}
      {can("finance.invoice") && <Link className={btn} href={`/finance/invoices/new?patientId=${patient.id}`}><FileText size={14} />{t("finance.newInvoice")}</Link>}
      {can("documents.issue") && <button className={btn} onClick={() => { setForm({ type: "SICK_LEAVE" }); setModal("cert"); }}><FileBadge size={14} />{t("docs.newCertificate")}</button>}
      {can("documents.issue") && <button className={btn} onClick={() => { setForm({ urgency: "ROUTINE" }); setModal("ref"); }}><Send size={14} />{t("docs.newReferral")}</button>}
      {can("patients.delete") && !patient.anonymized && (
        <>
          <button className="btn-secondary btn-sm" onClick={toggleActive}>{patient.isActive ? <><UserX size={14} />{t("patients.deactivate")}</> : <><UserCheck size={14} />{t("patients.activate")}</>}</button>
          <button className="btn-danger btn-sm" onClick={anonymize}><EraserIcon size={14} />{t("patients.anonymize")}</button>
        </>
      )}

      <Modal open={modal === "cert"} onClose={() => setModal(null)} title={`${t("docs.newCertificate")} — ${patient.name}`}
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>{t("common.cancel")}</button><SubmitButton busy={busy} onClick={() => issue("cert")}>{t("common.save")} & PDF</SubmitButton></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label={t("docs.certType")} value={form.type ?? ""} onChange={set("type")}>
            {["SICK_LEAVE", "FITNESS", "GENERAL"].map((k) => <option key={k} value={k}>{t(`docs.certTypes.${k}`)}</option>)}
          </Select>
          {!isDoctor && <Select label={t("common.doctor")} value={form.doctorId ?? ""} onChange={set("doctorId")}><option value="">{t("common.select")}</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>}
          <Input label={t("common.from")} type="date" value={form.fromDate ?? ""} onChange={set("fromDate")} />
          <Input label={t("common.to")} type="date" value={form.toDate ?? ""} onChange={set("toDate")} />
          <Input className="sm:col-span-2" label={t("exams.diagnosis")} value={form.diagnosis ?? ""} onChange={set("diagnosis")} />
          <Textarea className="sm:col-span-2" label={t("docs.body")} required value={form.body ?? ""} onChange={set("body")} />
        </div>
      </Modal>

      <Modal open={modal === "ref"} onClose={() => setModal(null)} title={`${t("docs.newReferral")} — ${patient.name}`}
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>{t("common.cancel")}</button><SubmitButton busy={busy} onClick={() => issue("ref")}>{t("common.save")} & PDF</SubmitButton></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label={t("docs.toSpecialty")} required value={form.toSpecialty ?? ""} onChange={set("toSpecialty")}>
            <option value="">{t("common.select")}</option>
            {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
          </Select>
          <Input label={t("docs.toInstitution")} value={form.toInstitution ?? ""} onChange={set("toInstitution")} />
          <Select label={t("docs.urgency")} value={form.urgency ?? "ROUTINE"} onChange={set("urgency")}>
            {["ROUTINE", "URGENT", "EMERGENCY"].map((k) => <option key={k} value={k}>{t(`docs.urgencies.${k}`)}</option>)}
          </Select>
          {!isDoctor && <Select label={t("common.doctor")} value={form.doctorId ?? ""} onChange={set("doctorId")}><option value="">{t("common.select")}</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>}
          <Textarea className="sm:col-span-2" label={t("docs.reason")} required value={form.reason ?? ""} onChange={set("reason")} />
          <Textarea className="sm:col-span-2" label={t("docs.summary")} value={form.clinicalSummary ?? ""} onChange={set("clinicalSummary")} />
        </div>
      </Modal>
    </div>
  );
}

export function PhotoUpload({ patientId, hasPhoto, initials, canEdit }: { patientId: string; hasPhoto: boolean; initials: string; canEdit: boolean }) {
  const { fail } = useToast();
  const [v, setV] = useState(0);
  const [has, setHas] = useState(hasPhoto);
  const ref = useRef<HTMLInputElement>(null);
  async function upload(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    try { await api(`/api/patients/${patientId}/photo`, { form: fd }); setHas(true); setV(Date.now()); } catch (e) { fail(e); }
  }
  return (
    <div className="relative">
      <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-[5px] border-primary bg-primary-tint text-3xl font-semibold text-primary">
        {has ? <img src={`/api/patients/${patientId}/photo?v=${v}`} alt="" className="h-full w-full object-cover" /> : initials.toUpperCase()}
      </div>
      {canEdit && (
        <>
          <button type="button" onClick={() => ref.current?.click()} className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white shadow-row" aria-label="photo"><Camera size={15} /></button>
          <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </>
      )}
    </div>
  );
}

type Doc = { id: string; title: string; kind: string; fileName: string; size: number; mime: string; at: string; by: string };
type Issued = { id: string; kind: "certificate" | "referral"; number: string; label: string; at: string };

export function DocumentsPanel({ patientId, canWrite, docs, issued }: { patientId: string; canWrite: boolean; docs: Doc[]; issued: Issued[] }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState("DOCUMENT");
  const [title, setTitle] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return notify("error", t("documents.fileTooLarge"));
    const fd = new FormData();
    fd.append("file", file); fd.append("kind", kind); fd.append("title", title);
    setBusy(true);
    try { await api(`/api/patients/${patientId}/documents`, { form: fd }); notify("success", t("common.saved")); setTitle(""); if (fileRef.current) fileRef.current.value = ""; router.refresh(); } catch (err) { fail(err); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!(await confirm(t("common.confirm"), { danger: true }))) return;
    try { await api(`/api/documents/${id}`, { method: "DELETE" }); router.refresh(); } catch (e) { fail(e); }
  }
  return (
    <div className="space-y-4">
      {canWrite && (
        <form onSubmit={upload} className="card grid items-end gap-3 md:grid-cols-[1fr_1fr_1.5fr_auto]">
          <Select label={t("documents.kind")} value={kind} onChange={(e) => setKind(e.target.value)}>
            {["DOCUMENT", "PHOTO", "CONSENT", "LAB", "IMAGING"].map((k) => <option key={k} value={k}>{t(`documents.kinds.${k}`)}</option>)}
          </Select>
          <Input label={t("documents.titleField")} value={title} onChange={(e) => setTitle(e.target.value)} />
          <div><label className="label">{t("common.upload")} (PDF, JPG, PNG, WEBP · ≤10 MB)</label><input ref={fileRef} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="input py-1.5" required /></div>
          <SubmitButton busy={busy}><Upload size={16} />{t("common.upload")}</SubmitButton>
        </form>
      )}
      <div className="rows">
        {docs.map((d) => (
          <div key={d.id} className="row-card lg:grid-cols-[2fr_1fr_1fr_auto]">
            <span><span className="font-medium text-ink-strong">{d.title}</span><span className="block text-xs text-ink-muted">{d.fileName} · {(d.size / 1024).toFixed(0)} KB</span></span>
            <span className="text-sm text-primary">{t(`documents.kinds.${d.kind}`)}</span>
            <span className="text-xs text-ink-muted">{d.at} · {d.by}</span>
            <span className="flex gap-2">
              <a className="btn-icon" href={`/api/documents/${d.id}?inline=1`} target="_blank" rel="noopener" aria-label={t("common.view")}><Download size={16} /></a>
              {canWrite && <button className="btn-icon text-red" onClick={() => remove(d.id)} aria-label={t("common.delete")}><Trash2 size={16} /></button>}
            </span>
          </div>
        ))}
        {issued.map((d) => (
          <div key={d.id} className="row-card lg:grid-cols-[2fr_1fr_1fr_auto]">
            <span className="font-medium text-ink-strong">{d.label}</span>
            <span className="text-sm text-primary">{d.number}</span>
            <span className="text-xs text-ink-muted">{d.at}</span>
            <a className="inline-flex items-center gap-1 text-sm font-medium text-orange" href={`/api/pdf/${d.kind}/${d.id}`} target="_blank" rel="noopener">PDF<Download size={14} /></a>
          </div>
        ))}
        {docs.length + issued.length === 0 && <p className="text-sm text-ink-muted">{t("common.noData")}</p>}
      </div>
    </div>
  );
}

type Consent = { id: string; type: string; version: string; grantedAt: string; revokedAt: string | null; by: string; notes: string | null };

export function ConsentsPanel({ patientId, canWrite, items }: { patientId: string; canWrite: boolean; items: Consent[] }) {
  const { t } = useT();
  const { fail, notify } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [type, setType] = useState("TREATMENT");
  const [notes, setNotes] = useState("");
  async function add() {
    try { await api(`/api/patients/${patientId}/consents`, { body: { type, notes } }); notify("success", t("common.saved")); setNotes(""); router.refresh(); } catch (e) { fail(e); }
  }
  async function revoke(id: string) {
    if (!(await confirm(t("common.confirm"), { danger: true }))) return;
    try { await api(`/api/consents/${id}`, { method: "DELETE" }); router.refresh(); } catch (e) { fail(e); }
  }
  return (
    <div className="space-y-4">
      {canWrite && (
        <div className="card grid items-end gap-3 md:grid-cols-[1fr_2fr_auto]">
          <Select label={t("common.type")} value={type} onChange={(e) => setType(e.target.value)}>
            {["TREATMENT", "DATA_PROCESSING", "SMS_REMINDERS", "PHOTO", "RESEARCH"].map((k) => <option key={k} value={k}>{t(`consents.types.${k}`)}</option>)}
          </Select>
          <Input label={t("common.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button className="btn-primary" onClick={add}><Plus size={16} />{t("consents.add")}</button>
        </div>
      )}
      <div className="rows">
        {items.map((c) => (
          <div key={c.id} className="row-card lg:grid-cols-[2fr_1fr_1.5fr_auto]">
            <span className="font-medium text-ink-strong">{t(`consents.types.${c.type}`)} <span className="text-xs text-ink-muted">v{c.version}</span>{c.notes && <span className="block text-xs text-ink-muted">{c.notes}</span>}</span>
            <span>{c.revokedAt ? <Badge value="CANCELLED" label={`${t("consents.revoked")} ${c.revokedAt}`} /> : <Badge value="ACTIVE" label={t("consents.granted")} />}</span>
            <span className="text-xs text-ink-muted">{c.grantedAt} · {c.by}</span>
            <span>{canWrite && !c.revokedAt && <button className="btn-danger btn-sm" onClick={() => revoke(c.id)}>{t("consents.revoke")}</button>}</span>
          </div>
        ))}
        {items.length === 0 && <p className="text-sm text-ink-muted">{t("common.noData")}</p>}
      </div>
    </div>
  );
}
