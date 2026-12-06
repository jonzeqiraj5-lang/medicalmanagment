"use client";

import { useState } from "react";
import { Plus, Pencil, KeyRound, ShieldOff, Unlock, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { dicts } from "@/lib/i18n";
import { useT, useConfirm } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Input, Select, Checkbox, SubmitButton, Modal, Badge } from "@/components/ui";

type Slot = { weekday: number; startTime: string; endTime: string };
type U = {
  id?: string; username: string; email: string; firstName: string; lastName: string; title: string; phone: string; licenseNumber: string; specialty: string; color: string;
  roleId: string; departmentIds: string[]; locale: "sq" | "en"; isActive: boolean; schedule: Slot[]; password?: string;
  totpEnabled?: boolean; locked?: boolean; lastLoginAt?: string | null; isSuperAdmin?: boolean;
};

export function Users({ title, rows, roles, departments, me }: { title: string; rows: U[]; roles: { id: string; key: string; name: string }[]; departments: { id: string; name: string }[]; me: string }) {
  const { t, locale } = useT();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<U | null>(null);
  const [pw, setPw] = useState<{ id: string; name: string; password: string } | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const { busy, errors, run } = useSaver();
  const roleOf = new Map(roles.map((r) => [r.id, r]));
  const isPending = (u: U) => !u.isActive && roleOf.get(u.roleId)?.key === "PENDING";
  const pending = rows.filter(isPending);
  const assignable = roles.filter((r) => r.key !== "PENDING");
  // Approving = choosing a real role and activating, in one step.
  const approve = (u: U) => setEdit({ ...u, roleId: "", isActive: true });
  const list = rows.filter((u) => !isPending(u)).filter((u) => (!role || u.roleId === role) && (!q || `${u.firstName} ${u.lastName} ${u.username}`.toLowerCase().includes(q.toLowerCase())));
  const isDoctor = (u: U) => roleOf.get(u.roleId)?.key === "DOCTOR";
  const blank: U = { username: "", email: "", firstName: "", lastName: "", title: "", phone: "", licenseNumber: "", specialty: "", color: "#06B8B7", roleId: roles.find((r) => r.key === "DOCTOR")?.id ?? roles[0]?.id ?? "", departmentIds: [], locale: "sq", isActive: true, schedule: [], password: "" };
  const wd = dicts[locale].weekdaysShort;
  const patch = (id: string, b: object, msg?: string) => run(() => api(`/api/users/${id}`, { method: "PATCH", body: b }), undefined, msg);

  return (
    <div>
      <PageHeader title={title} subtitle={`${rows.filter((u) => u.isActive).length} ${t("common.active").toLowerCase()} / ${rows.length}`} actions={<button className="btn-primary" onClick={() => setEdit(blank)}><Plus size={16} />{t("settings.newUser")}</button>} />
      {pending.length > 0 && (
        <section className="card mb-4 border-l-4 border-primary">
          <h2 className="mb-1 font-semibold text-ink-strong">{t("settings.pendingRequests")} ({pending.length})</h2>
          <p className="mb-3 text-sm text-ink-muted">{t("settings.pendingHint")}</p>
          <ul className="divide-y divide-divider">
            {pending.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span><span className="font-medium text-ink-strong">{u.firstName} {u.lastName}</span> <span className="font-mono text-xs text-ink-muted">{u.username}</span>{(u.email || u.phone) && <span className="block text-xs text-ink-muted">{[u.email, u.phone].filter(Boolean).join(" · ")}</span>}</span>
                <button className="btn-primary btn-sm" onClick={() => approve(u)}>{t("settings.approve")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative w-72"><Search size={16} className="absolute left-3 top-3 text-ink-muted" /><input className="input pl-9" placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="input w-60" aria-label={t("settings.role")} value={role} onChange={(e) => setRole(e.target.value)}><option value="">{t("settings.role")}: {t("common.all")}</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>{t("common.name")}</th><th>{t("settings.username")}</th><th>{t("settings.role")}</th><th>{t("settings.lastLogin")}</th><th>{t("common.status")}</th><th className="text-right">{t("common.actions")}</th></tr></thead>
          <tbody>{list.map((u) => (
            <tr key={u.id} className={u.isActive ? "" : "opacity-60"}>
              <td><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: u.color }} /><span className="font-medium text-ink-strong">{u.title ? `${u.title} ` : ""}{u.firstName} {u.lastName}</span>{u.specialty && <div className="text-xs text-ink-muted">{u.specialty}</div>}</td>
              <td className="font-mono text-xs">{u.username}</td>
              <td>{roleOf.get(u.roleId)?.name}</td>
              <td className="text-sm">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "—"}</td>
              <td className="space-x-1">
                <Badge value={u.isActive ? "ACTIVE" : "INACTIVE"} label={u.isActive ? t("common.active") : t("common.inactive")} />
                {u.totpEnabled && <Badge value="VERIFIED" label="2FA" />}
                {u.locked && <Badge value="CANCELLED" label={t("settings.locked")} />}
              </td>
              <td className="whitespace-nowrap text-right">
                <button className="btn-icon" title={t("common.edit")} aria-label={t("common.edit")} onClick={() => setEdit({ ...u })}><Pencil size={16} /></button>
                <button className="btn-icon" title={t("settings.resetPassword")} aria-label={t("settings.resetPassword")} onClick={() => setPw({ id: u.id!, name: `${u.firstName} ${u.lastName}`, password: "" })}><KeyRound size={16} /></button>
                {u.totpEnabled && <button className="btn-icon" title={t("settings.reset2fa")} aria-label={t("settings.reset2fa")} onClick={async () => { if (await confirm(t("settings.reset2faConfirm"), { danger: true })) patch(u.id!, { action: "reset2fa" }); }}><ShieldOff size={16} /></button>}
                {u.locked && <button className="btn-icon" title={t("settings.unlock")} aria-label={t("settings.unlock")} onClick={() => patch(u.id!, { action: "unlock" })}><Unlock size={16} /></button>}
                {u.id !== me && <button className={u.isActive ? "btn-secondary btn-sm ml-1 text-red-dark" : "btn-secondary btn-sm ml-1"} onClick={async () => { if (!u.isActive || (await confirm(t("settings.deactivateConfirm"), { danger: true }))) patch(u.id!, { action: "setActive", isActive: !u.isActive }); }}>{u.isActive ? t("settings.deactivate") : t("settings.activate")}</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>

      {pw && (
        <Modal open onClose={() => setPw(null)} title={`${t("settings.resetPassword")} · ${pw.name}`} footer={<><button className="btn-secondary" onClick={() => setPw(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} onClick={() => run(() => api(`/api/users/${pw.id}`, { method: "PATCH", body: { action: "resetPassword", password: pw.password } }), () => setPw(null))}>{t("common.save")}</SubmitButton></>}>
          <Input label={t("settings.newPassword")} type="password" autoComplete="new-password" required value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} error={errors.password?.map((k) => t(k))} hint={t("auth.pwPolicy")} />
          <p className="mt-2 text-xs text-ink-muted">{t("settings.resetPasswordNote")}</p>
        </Modal>
      )}

      {edit && (
        <Modal wide open onClose={() => setEdit(null)} title={edit.id ? t("common.edit") : t("settings.newUser")} footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} disabled={!assignable.some((r) => r.id === edit.roleId)} onClick={() => run(() => api(edit.id ? `/api/users/${edit.id}` : "/api/users", { method: edit.id ? "PUT" : "POST", body: edit }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label={t("settings.titleField")} placeholder="Dr." value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            <Input label={t("settings.firstName")} required value={edit.firstName} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} error={errors.firstName} />
            <Input label={t("settings.lastName")} required value={edit.lastName} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} error={errors.lastName} />
            <Input label={t("settings.username")} required autoComplete="off" value={edit.username} onChange={(e) => setEdit({ ...edit, username: e.target.value.toLowerCase() })} error={errors.username} />
            <Input label={t("common.email")} type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} error={errors.email} />
            <Input label={t("common.phone")} placeholder="+383 44 000 000" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            <Select label={t("settings.role")} value={edit.roleId} onChange={(e) => setEdit({ ...edit, roleId: e.target.value })} disabled={edit.id === me}>{!assignable.some((r) => r.id === edit.roleId) && <option value={edit.roleId}>{t("settings.chooseRole")}</option>}{assignable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
            <Select label={t("nav.language")} value={edit.locale} onChange={(e) => setEdit({ ...edit, locale: e.target.value as "sq" | "en" })}><option value="sq">Shqip</option><option value="en">English</option></Select>
            <Input label={t("common.color")} type="color" className="h-[42px]" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} />
            {!edit.id && <Input className="sm:col-span-3" label={t("settings.initialPassword")} type="password" autoComplete="new-password" required value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} error={errors.password?.map((k) => t(k))} hint={t("auth.pwPolicy")} />}
            {isDoctor(edit) && <>
              <Input label={t("settings.license")} value={edit.licenseNumber} onChange={(e) => setEdit({ ...edit, licenseNumber: e.target.value })} />
              <Input className="sm:col-span-2" label={t("settings.specialty")} value={edit.specialty} onChange={(e) => setEdit({ ...edit, specialty: e.target.value })} />
            </>}
            <div className="sm:col-span-3">
              <div className="label mb-1">{t("settings.departments")}</div>
              <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-input border border-divider p-2">
                {departments.map((d) => {
                  const on = edit.departmentIds.includes(d.id);
                  return <button type="button" key={d.id} className={`rounded-pill border px-3 py-1 text-xs ${on ? "border-primary bg-primary text-white" : "border-divider hover:border-primary"}`} aria-pressed={on} onClick={() => setEdit({ ...edit, departmentIds: on ? edit.departmentIds.filter((x) => x !== d.id) : [...edit.departmentIds, d.id] })}>{d.name}</button>;
                })}
              </div>
            </div>
            {isDoctor(edit) && (
              <div className="sm:col-span-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="label">{t("settings.schedule")}</span>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setEdit({ ...edit, schedule: [...edit.schedule, { weekday: 1, startTime: "08:00", endTime: "16:00" }] })}><Plus size={14} />{t("common.add")}</button>
                </div>
                {edit.schedule.length === 0 && <p className="text-xs text-ink-muted">{t("settings.noSchedule")}</p>}
                <div className="space-y-2">
                  {edit.schedule.map((s, i) => (
                    <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
                      <select className="input" aria-label={t("settings.weekday")} value={s.weekday} onChange={(e) => setEdit({ ...edit, schedule: edit.schedule.map((x, j) => (i === j ? { ...x, weekday: Number(e.target.value) } : x)) })}>{wd.map((d, k) => <option key={k} value={k + 1}>{d}</option>)}</select>
                      <Input type="time" aria-label={t("settings.openTime")} value={s.startTime} onChange={(e) => setEdit({ ...edit, schedule: edit.schedule.map((x, j) => (i === j ? { ...x, startTime: e.target.value } : x)) })} />
                      <Input type="time" aria-label={t("settings.closeTime")} value={s.endTime} onChange={(e) => setEdit({ ...edit, schedule: edit.schedule.map((x, j) => (i === j ? { ...x, endTime: e.target.value } : x)) })} />
                      <button type="button" className="btn-icon text-red-dark" aria-label={t("common.delete")} onClick={() => setEdit({ ...edit, schedule: edit.schedule.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
                {errors.schedule && <p className="mt-1 text-xs text-red-dark">{t("settings.hoursInvalid")}</p>}
              </div>
            )}
            {edit.id !== me && <Checkbox label={t("common.active")} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />}
          </div>
        </Modal>
      )}
    </div>
  );
}
