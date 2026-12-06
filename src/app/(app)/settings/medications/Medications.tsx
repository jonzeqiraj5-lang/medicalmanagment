"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { PageHeader, Input, Select, SubmitButton, Modal, Badge, SearchBox } from "@/components/ui";

type Med = { id?: string; genericName: string; brandName: string; form: string; strength: string; route: string; atcCode: string; isActive?: boolean; own?: boolean };
const ROUTES = ["oral", "iv", "im", "sc", "topical", "inhal", "rectal", "ophth", "nasal", "sl"];

export function Medications({ title, rows }: { title: string; q: string; rows: Med[] }) {
  const { t } = useT();
  const [edit, setEdit] = useState<Med | null>(null);
  const { busy, errors, run } = useSaver();
  return (
    <div>
      <PageHeader title={title} subtitle={t("settings.medsNote")} actions={<button className="btn-primary" onClick={() => setEdit({ genericName: "", brandName: "", form: "tabletë", strength: "", route: "oral", atcCode: "" })}><Plus size={16} />{t("common.add")}</button>} />
      <div className="mb-4"><SearchBox placeholder={t("rx.searchMed")} /></div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>{t("settings.generic")}</th><th>{t("settings.brand")}</th><th>{t("settings.form")}</th><th>{t("settings.strength")}</th><th>{t("settings.route")}</th><th>ATC</th><th>{t("settings.source")}</th><th /></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.id} className={m.isActive ? "" : "opacity-60"}>
              <td className="font-medium">{m.genericName}</td><td>{m.brandName || "—"}</td><td>{m.form}</td><td>{m.strength}</td><td>{t(`rx.routes.${m.route}`)}</td><td className="font-mono text-xs">{m.atcCode}</td>
              <td><Badge value={m.own ? "OPEN" : "CLOSED"} label={m.own ? t("settings.clinicMed") : t("settings.sharedCatalog")} /></td>
              <td className="text-right">{m.own && <button className="btn-secondary btn-sm" onClick={() => run(() => api(`/api/medications/${m.id}`, { method: "PATCH", body: { isActive: !m.isActive } }))}>{m.isActive ? t("settings.deactivate") : t("settings.activate")}</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={t("common.add")} footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} onClick={() => run(() => api("/api/medications", { body: edit }), () => setEdit(null))}>{t("common.save")}</SubmitButton></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t("settings.generic")} required value={edit.genericName} onChange={(e) => setEdit({ ...edit, genericName: e.target.value })} error={errors.genericName} />
            <Input label={t("settings.brand")} value={edit.brandName} onChange={(e) => setEdit({ ...edit, brandName: e.target.value })} />
            <Input label={t("settings.form")} required value={edit.form} onChange={(e) => setEdit({ ...edit, form: e.target.value })} error={errors.form} />
            <Input label={t("settings.strength")} required placeholder="500 mg" value={edit.strength} onChange={(e) => setEdit({ ...edit, strength: e.target.value })} error={errors.strength} />
            <Select label={t("settings.route")} value={edit.route} onChange={(e) => setEdit({ ...edit, route: e.target.value })}>{ROUTES.map((r) => <option key={r} value={r}>{t(`rx.routes.${r}`)}</option>)}</Select>
            <Input label="ATC" value={edit.atcCode} onChange={(e) => setEdit({ ...edit, atcCode: e.target.value.toUpperCase() })} />
          </div>
        </Modal>
      )}
    </div>
  );
}
