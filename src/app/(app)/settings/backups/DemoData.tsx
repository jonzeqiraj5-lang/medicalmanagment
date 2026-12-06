"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useT } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { Input, Modal, SubmitButton } from "@/components/ui";

export function DemoData({ items, blocked }: { items: { label: string; n: number }[]; blocked: boolean }) {
  const { t } = useT();
  const { busy, run } = useSaver();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const list = <ul className="grid gap-x-6 text-sm sm:grid-cols-2">{items.map((i) => <li key={i.label} className="flex justify-between border-b border-divider py-1"><span>{i.label}</span><b>{i.n}</b></li>)}</ul>;
  return (
    <div className="card space-y-3 border-l-4 border-red-dark">
      <h2 className="card-title">{t("settings.demoTitle")}</h2>
      <p className="text-sm">{t("settings.demoNote")}</p>
      {list}
      <p className="text-sm">{t("settings.demoKept")}</p>
      {blocked ? <p className="rounded-tile bg-th-bg px-4 py-3 text-sm">{t("settings.demoOwnAccount")}</p>
        : <button className="btn-secondary text-red-dark" onClick={() => { setWord(""); setOpen(true); }}><Trash2 size={16} />{t("settings.demoDelete")}</button>}
      {open && (
        <Modal open onClose={() => setOpen(false)} title={t("settings.demoDelete")} footer={<>
          <button className="btn-secondary" onClick={() => setOpen(false)}>{t("common.cancel")}</button>
          <SubmitButton busy={busy} disabled={word.trim().toUpperCase() !== t("settings.demoWord")} onClick={() => run(() => api("/api/settings/demo-data", { body: { confirm: "DELETE-DEMO" } }), () => setOpen(false), t("settings.demoDone"))}>{t("settings.demoDelete")}</SubmitButton></>}>
          <div className="space-y-4">
            <p className="text-sm font-medium text-red-dark">{t("settings.demoWarning")}</p>
            {list}
            <Input label={t("settings.demoType")} autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
          </div>
        </Modal>
      )}
    </div>
  );
}
