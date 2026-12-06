"use client";

import { useMemo, useState } from "react";
import { Plus, Pencil, Search } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { fmtMoney } from "@/lib/format";
import { PageHeader, Input, Select, Checkbox, SubmitButton, Modal, Badge } from "@/components/ui";

type Svc = { id?: string; code: string; name: string; category: string; price: string; durationMin: number; departmentId: string; isActive: boolean };
const CATS = ["CONSULTATION", "PROCEDURE", "LAB", "IMAGING", "OTHER"];

export function Services({ title, rows, departments }: { title: string; rows: Svc[]; departments: { id: string; name: string }[] }) {
  const { t } = useT();
  const [edit, setEdit] = useState<Svc | null>(null);
  const [q, setQ] = useState("");
  const [dep, setDep] = useState("");
  const { busy, errors, run } = useSaver();
  const depName = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  const list = rows.filter((s) => (!dep || s.departmentId === dep) && (!q || `${s.code} ${s.name}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <PageHeader title={title} actions={<button className="btn-primary" onClick={() => setEdit({ code: "", name: "", category: "CONSULTATION", price: "", durationMin: 20, departmentId: dep, isActive: true })}><Plus size={16} />{t("common.add")}</button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative w-72"><Search size={16} className="absolute left-3 top-3 text-ink-muted" /><input className="input pl-9" placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="input w-60" value={dep} onChange={(e) => setDep(e.target.value)} aria-label={t("common.department")}><option value="">{t("common.department")}: {t("common.all")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>{t("common.code")}</th><th>{t("common.name")}</th><th>{t("common.department")}</th><th>{t("common.category")}</th><th className="text-right">{t("settings.duration")}</th><th className="text-right">{t("common.price")}</th><th>{t("common.status")}</th><th /></tr></thead>
          <tbody>{list.map((s) => (
            <tr key={s.id} className={s.isActive ? "" : "opacity-60"}>
              <td className="font-mono text-xs">{s.code}</td><td className="font-medium">{s.name}</td><td>{depName.get(s.departmentId) ?? "—"}</td>
              <td>{t(`settings.serviceCats.${s.category}`)}</td><td className="text-right">{s.durationMin} min</td><td className="text-right font-semibold">{fmtMoney(s.price)}</td>
              <td><Badge value={s.isActive ? "ACTIVE" : "INACTIVE"} label={s.isActive ? t("common.active") : t("common.inactive")} /></td>
              <td className="text-right"><button className="btn-icon" aria-label={t("common.edit")} onClick={() => setEdit({ ...s, price: s.price.replace(".", ",") })}><Pencil size={16} /></button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-ink-muted">{t("settings.priceNote")}</p>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? t("common.edit") : t("common.add")} footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} onClick={() => run(() => api(edit.id ? `/api/services/${edit.id}` : "/api/services", { method: edit.id ? "PUT" : "POST", body: { ...edit, departmentId: edit.departmentId || null } }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t("common.code")} required value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} error={errors.code} />
            <Select label={t("common.category")} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{t(`settings.serviceCats.${c}`)}</option>)}</Select>
            <Input className="sm:col-span-2" label={t("common.name")} required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={errors.name} />
            <Select label={t("common.department")} value={edit.departmentId} onChange={(e) => setEdit({ ...edit, departmentId: e.target.value })}><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
            <Input label={`${t("common.price")} (€)`} required inputMode="decimal" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} error={errors.price} />
            <Input label={`${t("settings.duration")} (min)`} type="number" min={5} max={480} value={edit.durationMin} onChange={(e) => setEdit({ ...edit, durationMin: Number(e.target.value) })} error={errors.durationMin} />
            <div className="flex items-end pb-2"><Checkbox label={t("common.active")} checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
