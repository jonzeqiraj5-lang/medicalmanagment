"use client";

import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { PageHeader, Input, Textarea, Checkbox, SubmitButton, Modal, Badge } from "@/components/ui";

type Dep = { id?: string; code: string; nameSq: string; nameEn: string; description: string; color: string; isActive: boolean; doctors?: number; services?: number };

export function Departments({ title, rows }: { title: string; rows: Dep[] }) {
  const { t, locale } = useT();
  const [edit, setEdit] = useState<Dep | null>(null);
  const { busy, errors, run } = useSaver();
  return (
    <div>
      <PageHeader title={title} subtitle={`${rows.filter((r) => r.isActive).length} ${t("common.active").toLowerCase()}`} actions={<button className="btn-primary" onClick={() => setEdit({ code: "", nameSq: "", nameEn: "", description: "", color: "#06B8B7", isActive: true })}><Plus size={16} />{t("common.add")}</button>} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((d) => (
          <div key={d.id} className={`card flex items-start gap-3 ${d.isActive ? "" : "opacity-60"}`}>
            <span className="mt-1 h-8 w-1.5 shrink-0 rounded-full" style={{ background: d.color }} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-ink-strong">{locale === "en" ? d.nameEn : d.nameSq}</div>
              <div className="text-xs text-ink-muted">{d.code} · {d.doctors} {t("settings.doctorsCount")} · {d.services} {t("finance.services").toLowerCase()}</div>
              {!d.isActive && <Badge value="INACTIVE" label={t("common.inactive")} />}
            </div>
            <button className="btn-icon" aria-label={t("common.edit")} onClick={() => setEdit(d)}><Pencil size={16} /></button>
          </div>
        ))}
      </div>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? t("common.edit") : t("common.add")} footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} onClick={() => run(() => api(edit.id ? `/api/departments/${edit.id}` : "/api/departments", { method: edit.id ? "PUT" : "POST", body: edit }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t("common.code")} required value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} error={errors.code} hint="KAR, PED-2…" />
            <Input label={t("common.color")} type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} className="h-[42px]" />
            <Input label={t("settings.nameSq")} required value={edit.nameSq} onChange={(e) => setEdit({ ...edit, nameSq: e.target.value })} error={errors.nameSq} />
            <Input label={t("settings.nameEn")} required value={edit.nameEn} onChange={(e) => setEdit({ ...edit, nameEn: e.target.value })} error={errors.nameEn} />
            <Textarea className="sm:col-span-2" rows={2} label={t("common.description")} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            <Checkbox label={t("common.active")} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
          </div>
        </Modal>
      )}
    </div>
  );
}
