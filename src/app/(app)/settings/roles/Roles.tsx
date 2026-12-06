"use client";

import { useState } from "react";
import { Plus, Pencil, Trash2, Lock, Eye } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useConfirm } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { PageHeader, Input, SubmitButton, Modal, Badge } from "@/components/ui";

type Role = { id?: string; key?: string; nameSq: string; nameEn: string; permissions: string[]; isSystem?: boolean; users?: number };

export function Roles({ title, rows, all, mine }: { title: string; rows: Role[]; all: string[]; mine: string[] }) {
  const { t, locale } = useT();
  const confirm = useConfirm();
  const [edit, setEdit] = useState<Role | null>(null);
  const { busy, errors, run } = useSaver();
  const groups = all.reduce<Record<string, string[]>>((g, p) => { const k = p.split(".")[0]; (g[k] ??= []).push(p); return g; }, {});
  const ro = !!edit?.isSystem;
  return (
    <div>
      <PageHeader title={title} actions={<button className="btn-primary" onClick={() => setEdit({ nameSq: "", nameEn: "", permissions: ["dashboard.view"] })}><Plus size={16} />{t("settings.newRole")}</button>} />
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>{t("common.name")}</th><th className="text-right">{t("settings.permissions")}</th><th className="text-right">{t("settings.users")}</th><th /><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="font-medium text-ink-strong">{locale === "en" ? r.nameEn : r.nameSq}</td>
              <td className="text-right">{r.permissions.length} / {all.length}</td>
              <td className="text-right">{r.users}</td>
              <td>{r.isSystem && <Badge value="CLOSED" label={<span className="inline-flex items-center gap-1"><Lock size={11} />{t("settings.systemRole")}</span>} />}</td>
              <td className="whitespace-nowrap text-right">
                <button className="btn-icon" aria-label={r.isSystem ? t("common.view") : t("common.edit")} onClick={() => setEdit({ ...r })}>{r.isSystem ? <Eye size={16} /> : <Pencil size={16} />}</button>
                {!r.isSystem && <button className="btn-icon text-red-dark" aria-label={t("common.delete")} disabled={!!r.users} title={r.users ? t("settings.roleInUse") : ""} onClick={async () => { if (await confirm(t("common.confirm"), { danger: true })) run(() => api(`/api/roles/${r.id}`, { method: "DELETE" }), undefined, t("common.deleted")); }}><Trash2 size={16} /></button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-ink-muted">{t("settings.rolesNote")}</p>
      {edit && (
        <Modal wide open onClose={() => setEdit(null)} title={ro ? (locale === "en" ? edit.nameEn : edit.nameSq) : edit.id ? t("common.edit") : t("settings.newRole")}
          footer={ro ? <button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.close")}</button> : <><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
            <SubmitButton busy={busy} onClick={() => run(() => api(edit.id ? `/api/roles/${edit.id}` : "/api/roles", { method: edit.id ? "PUT" : "POST", body: { nameSq: edit.nameSq, nameEn: edit.nameEn, permissions: edit.permissions } }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          {!ro && <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <Input label={t("settings.nameSq")} required value={edit.nameSq} onChange={(e) => setEdit({ ...edit, nameSq: e.target.value })} error={errors.nameSq} />
            <Input label={t("settings.nameEn")} required value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} error={errors.nameEn} />
          </div>}
          {ro && <p className="mb-3 text-sm text-ink-muted">{t("settings.systemRoleNote")}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(groups).map(([g, perms]) => (
              <fieldset key={g} className="rounded-tile border border-divider p-3">
                <legend className="px-1 text-xs font-semibold uppercase text-teal-dark">{t(`perms.groups.${g}`)}</legend>
                {perms.map((p) => {
                  const on = edit.permissions.includes(p);
                  const grantable = mine.includes(p);
                  return (
                    <label key={p} className={`flex items-center gap-2 py-0.5 text-sm ${!grantable && !ro ? "opacity-50" : ""}`}>
                      <input type="checkbox" className="h-4 w-4 accent-primary" checked={on} disabled={ro || !grantable}
                        onChange={(e) => setEdit({ ...edit, permissions: e.target.checked ? [...edit.permissions, p] : edit.permissions.filter((x) => x !== p) })} />
                      {t(`perms.${p.replace(".", "_")}`)}
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
          {errors.permissions && <p className="mt-2 text-xs text-red-dark">{t("settings.escalation")}</p>}
        </Modal>
      )}
    </div>
  );
}
