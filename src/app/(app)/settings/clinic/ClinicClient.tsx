"use client";

import { useRef, useState } from "react";
import { Plus, Upload, Trash2, Pencil } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "@/components/providers";
import { dicts } from "@/lib/i18n";
import { useSaver } from "@/components/useSaver";
import { Input, Select, Textarea, Checkbox, SubmitButton, Modal, Badge } from "@/components/ui";

type ClinicData = {
  name: string; legalName: string; businessNumber: string; fiscalNumber: string; vatNumber: string; address: string; city: string; phone: string; email: string; website: string;
  bankName: string; bankAccount: string; defaultLocale: "sq" | "en"; vatEnabled: boolean; vatRate: string; invoicePrefix: string; invoiceFooter: string;
  sessionTimeoutMin: number; retentionYears: number; require2fa: boolean; slotMinutes: number;
};

export function ClinicForm({ initial }: { initial: ClinicData }) {
  const { t } = useT();
  const [f, setF] = useState(initial);
  const { busy, errors, run } = useSaver();
  const set = <K extends keyof ClinicData>(k: K) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const txt = (k: keyof ClinicData, label: string, extra: Record<string, unknown> = {}) => <Input label={label} value={String(f[k] ?? "")} onChange={set(k)} error={errors[k]} {...extra} />;
  return (
    <div className="card space-y-5">
      <section>
        <h2 className="card-title mb-3">{t("settings.clinic")}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {txt("name", t("settings.clinicName"), { required: true })}{txt("legalName", t("settings.legalName"))}{txt("businessNumber", t("settings.businessNumber"))}
          {txt("fiscalNumber", t("settings.fiscalNumber"))}{txt("vatNumber", t("settings.vatNumber"))}{txt("address", t("common.address"))}
          {txt("city", t("common.city"))}{txt("phone", t("common.phone"), { placeholder: "+383 38 000 000" })}{txt("email", t("common.email"), { type: "email" })}
          {txt("website", "Web")}{txt("bankName", t("settings.bankName"))}{txt("bankAccount", t("settings.bankAccount"))}
          <Select label={t("nav.language")} value={f.defaultLocale} onChange={set("defaultLocale")}><option value="sq">Shqip</option><option value="en">English</option></Select>
        </div>
      </section>
      <section>
        <h2 className="card-title mb-3">{t("nav.invoicing")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {txt("invoicePrefix", t("settings.invoicePrefix"), { required: true })}
          <div className="flex items-end pb-2"><Checkbox label={t("settings.vatEnabled")} checked={f.vatEnabled} onChange={(e) => setF({ ...f, vatEnabled: e.target.checked })} /></div>
          {f.vatEnabled && txt("vatRate", t("settings.vatRate"), { inputMode: "decimal" })}
          <p className="text-xs text-orange md:col-span-3">{t("settings.vatNote")}</p>
          <Textarea className="md:col-span-3" rows={2} label={t("settings.invoiceFooter")} value={f.invoiceFooter} onChange={set("invoiceFooter")} />
        </div>
      </section>
      <section>
        <h2 className="card-title mb-3">{t("settings.security")} · {t("settings.privacy")}</h2>
        <div className="grid gap-4 md:grid-cols-4">
          {txt("sessionTimeoutMin", t("settings.sessionTimeout"), { type: "number", min: 5, max: 480 })}
          {txt("retentionYears", t("settings.retention"), { type: "number", min: 1, max: 100 })}
          <Select label={t("settings.slot")} value={String(f.slotMinutes)} onChange={(e) => setF({ ...f, slotMinutes: Number(e.target.value) })}>{[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m}</option>)}</Select>
          <div className="flex items-end pb-2"><Checkbox label={t("settings.require2fa")} checked={f.require2fa} onChange={(e) => setF({ ...f, require2fa: e.target.checked })} /></div>
          <p className="text-xs text-ink-muted md:col-span-4">{t("settings.retentionHint")}</p>
        </div>
      </section>
      <div className="flex justify-end"><SubmitButton busy={busy} onClick={() => run(() => api("/api/settings/clinic", { method: "PUT", body: f }))}>{t("common.save")}</SubmitButton></div>
    </div>
  );
}

export function LogoCard({ hasLogo }: { hasLogo: boolean }) {
  const { t } = useT();
  const ref = useRef<HTMLInputElement>(null);
  const { busy, run } = useSaver();
  const [v, setV] = useState(0);
  return (
    <div className="card">
      <h2 className="card-title mb-3">{t("settings.logo")}</h2>
      <div className="flex items-center gap-4">
        <div className="flex h-24 w-40 items-center justify-center rounded-tile border border-dashed border-divider bg-page">
          {hasLogo ? <img src={`/api/settings/logo?v=${v}`} alt={t("settings.logo")} className="max-h-20 max-w-36 object-contain" /> : <span className="text-xs text-ink-muted">—</span>}
        </div>
        <div className="space-y-2">
          <input ref={ref} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => {
            const file = e.target.files?.[0]; if (!file) return;
            const form = new FormData(); form.set("file", file);
            run(() => api("/api/settings/logo", { form }), () => setV(Date.now()));
            e.target.value = "";
          }} />
          <SubmitButton busy={busy} className="btn-secondary" onClick={() => ref.current?.click()}><Upload size={16} />{t("common.upload")}</SubmitButton>
          {hasLogo && <button className="btn-secondary block text-red-dark" onClick={() => run(() => api("/api/settings/logo", { method: "DELETE" }))}><Trash2 size={16} />{t("common.delete")}</button>}
          <p className="text-xs text-ink-muted">PNG / JPEG · max 10 MB</p>
        </div>
      </div>
    </div>
  );
}

type Day = { weekday: number; openTime: string; closeTime: string; isClosed: boolean };
export function HoursCard({ initial }: { initial: Day[] }) {
  const { t, locale } = useT();
  const [days, setDays] = useState(initial);
  const { busy, errors, run } = useSaver();
  const upd = (i: number, p: Partial<Day>) => setDays(days.map((d, j) => (i === j ? { ...d, ...p } : d)));
  return (
    <div className="card">
      <h2 className="card-title mb-3">{t("settings.hours")}</h2>
      <div className="space-y-2">
        {days.map((d, i) => (
          <div key={d.weekday} className="grid grid-cols-[110px_1fr_1fr_auto] items-center gap-2 text-sm">
            <span>{dicts[locale].weekdays[d.weekday - 1]}</span>
            <Input type="time" aria-label={t("settings.openTime")} value={d.openTime} disabled={d.isClosed} onChange={(e) => upd(i, { openTime: e.target.value })} />
            <Input type="time" aria-label={t("settings.closeTime")} value={d.closeTime} disabled={d.isClosed} onChange={(e) => upd(i, { closeTime: e.target.value })} />
            <Checkbox label={t("settings.closedDay")} checked={d.isClosed} onChange={(e) => upd(i, { isClosed: e.target.checked })} />
          </div>
        ))}
      </div>
      {errors.days && <p className="mt-2 text-xs text-red-dark">{t("settings.hoursInvalid")}</p>}
      <div className="mt-4 flex justify-end"><SubmitButton busy={busy} onClick={() => run(() => api("/api/settings/hours", { method: "PUT", body: { locationId: null, days } }))}>{t("common.save")}</SubmitButton></div>
    </div>
  );
}

type Loc = { id?: string; name: string; address: string; city: string; phone: string; isActive: boolean };
export function LocationsCard({ rows }: { rows: Loc[] }) {
  const { t } = useT();
  const [edit, setEdit] = useState<Loc | null>(null);
  const { busy, errors, run } = useSaver();
  return (
    <div className="card overflow-x-auto p-0">
      <div className="flex items-center justify-between p-4">
        <h2 className="card-title">{t("settings.locations")}</h2>
        <button className="btn-primary" onClick={() => setEdit({ name: "", address: "", city: "", phone: "", isActive: true })}><Plus size={16} />{t("common.add")}</button>
      </div>
      <table className="table">
        <thead><tr><th>{t("common.name")}</th><th>{t("common.address")}</th><th>{t("common.city")}</th><th>{t("common.phone")}</th><th>{t("common.status")}</th><th /></tr></thead>
        <tbody>{rows.map((l) => (
          <tr key={l.id}><td className="font-medium">{l.name}</td><td>{l.address}</td><td>{l.city}</td><td>{l.phone}</td>
            <td><Badge value={l.isActive ? "ACTIVE" : "INACTIVE"} label={l.isActive ? t("common.active") : t("common.inactive")} /></td>
            <td className="text-right"><button className="btn-icon" aria-label={t("common.edit")} onClick={() => setEdit(l)}><Pencil size={16} /></button></td></tr>
        ))}</tbody>
      </table>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? t("common.edit") : t("common.add")} footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} onClick={() => run(() => api(edit.id ? `/api/settings/locations/${edit.id}` : "/api/settings/locations", { method: edit.id ? "PUT" : "POST", body: edit }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t("common.name")} required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errors.name} />
            <Input label={t("common.phone")} value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            <Input label={t("common.address")} value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
            <Input label={t("common.city")} value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} />
            <Checkbox label={t("common.active")} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
          </div>
        </Modal>
      )}
    </div>
  );
}

