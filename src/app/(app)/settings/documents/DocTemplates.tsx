"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { PageHeader, Input, Select, Textarea, Checkbox, SubmitButton } from "@/components/ui";

type Tpl = { type: string; departmentId: string; title: string; headerText: string; introText: string; footerText: string; signatureLabel: string; showLogo: boolean; showSignature: boolean; accentColor: string };

export function DocTemplates({ title, rows, types, departments }: { title: string; rows: Tpl[]; types: string[]; departments: { id: string; name: string }[] }) {
  const { t } = useT();
  const [type, setType] = useState(types[0]);
  const [dep, setDep] = useState("");
  const find = (ty: string, d: string) => rows.find((r) => r.type === ty && r.departmentId === d);
  const fallback = (ty: string, d: string): Tpl => ({ ...(find(ty, "") ?? { title: t(`settings.docTypes.${ty}`), headerText: "", introText: "", footerText: "", signatureLabel: t("docs.signature"), showLogo: true, showSignature: true, accentColor: "#06B8B7" }), type: ty, departmentId: d });
  const [f, setF] = useState<Tpl>(find(type, dep) ?? fallback(type, dep));
  const { busy, errors, run } = useSaver();
  const pick = (ty: string, d: string) => { setType(ty); setDep(d); setF(find(ty, d) ?? fallback(ty, d)); };
  return (
    <div>
      <PageHeader title={title} />
      <div className="grid gap-5 xl:grid-cols-[260px_1fr]">
        <div className="card p-2">
          {types.map((ty) => (
            <button key={ty} className={`flex w-full items-center gap-2 rounded-input px-3 py-2 text-left text-sm ${type === ty ? "bg-primary-tint font-semibold text-primary" : "hover:bg-page"}`} onClick={() => pick(ty, dep)}>
              <FileText size={15} />{t(`settings.docTypes.${ty}`)}{rows.some((r) => r.type === ty) && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" aria-label="custom" />}
            </button>
          ))}
        </div>
        <div className="card space-y-4">
          <Select label={t("common.department")} value={dep} onChange={(e) => pick(type, e.target.value)} hint={t("settings.docDeptHint")}>
            <option value="">{t("settings.allDepartments")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <div className="grid gap-4 md:grid-cols-2">
            <Input label={t("settings.docTitle")} required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} error={errors.title} />
            <Input label={t("settings.signatureLabel")} required value={f.signatureLabel} onChange={(e) => setF({ ...f, signatureLabel: e.target.value })} />
            <Textarea className="md:col-span-2" rows={2} label={t("settings.header")} value={f.headerText} onChange={(e) => setF({ ...f, headerText: e.target.value })} />
            <Textarea className="md:col-span-2" rows={3} label={t("settings.intro")} value={f.introText} onChange={(e) => setF({ ...f, introText: e.target.value })} />
            <Input className="md:col-span-2" label={t("settings.footer")} value={f.footerText} onChange={(e) => setF({ ...f, footerText: e.target.value })} />
            <Input label={t("common.color")} type="color" className="h-[42px]" value={f.accentColor} onChange={(e) => setF({ ...f, accentColor: e.target.value })} />
            <div className="flex items-end gap-5 pb-2">
              <Checkbox label={t("settings.showLogo")} checked={f.showLogo} onChange={(e) => setF({ ...f, showLogo: e.target.checked })} />
              <Checkbox label={t("settings.showSignature")} checked={f.showSignature} onChange={(e) => setF({ ...f, showSignature: e.target.checked })} />
            </div>
          </div>
          <p className="text-xs text-ink-muted">{t("settings.docNote")}</p>
          <div className="flex justify-end"><SubmitButton busy={busy} onClick={() => run(() => api("/api/doc-templates", { method: "PUT", body: { ...f, departmentId: f.departmentId || null } }))}>{t("common.save")}</SubmitButton></div>
        </div>
      </div>
    </div>
  );
}
