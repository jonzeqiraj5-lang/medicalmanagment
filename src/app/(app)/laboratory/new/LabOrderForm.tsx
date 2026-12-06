"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Send } from "lucide-react";
import clsx from "clsx";
import { api } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { Textarea, Checkbox, SubmitButton } from "@/components/ui";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { fmtMoney } from "@/lib/format";

type Test = { id: string; code: string; name: string; category: string; unit: string | null; sampleType: string; price: string };

export function LabOrderForm({ patient: p0, examinationId, tests, canBill }: { patient: PickedPatient | null; examinationId: string | null; tests: Test[]; canBill: boolean }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [patient, setPatient] = useState(p0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [notes, setNotes] = useState("");
  const [bill, setBill] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = tests.filter((x) => !q || `${x.code} ${x.name} ${x.category}`.toLowerCase().includes(q.toLowerCase()));
  const cats = [...new Set(shown.map((x) => x.category))];
  // Sum in integer cents to avoid floating-point drift in the on-screen total.
  const totalCents = useMemo(() => tests.filter((x) => sel.has(x.id)).reduce((s, x) => s + Math.round(Number(x.price) * 100), 0), [sel, tests]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function submit() {
    setBusy(true);
    try {
      const r = await api<{ id: string }>("/api/lab/orders", { body: { patientId: patient?.id ?? "", examinationId, testIds: [...sel], notes, bill } });
      notify("success", t("common.saved"));
      router.push(`/laboratory/${r.id}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <div className="card"><PatientPicker value={patient} onChange={setPatient} required /></div>
        <div className="card">
          <div className="relative mb-4">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-value" />
            <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("lab.searchTests")} aria-label={t("lab.searchTests")} />
          </div>
          {cats.map((c) => (
            <div key={c} className="mb-4">
              <h3 className="section-title mb-2">{c}</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {shown.filter((x) => x.category === c).map((x) => (
                  <label key={x.id} className={clsx("flex cursor-pointer items-center justify-between gap-2 rounded-tile border px-3 py-2 text-sm transition-colors", sel.has(x.id) ? "border-primary bg-primary-tint" : "border-divider hover:bg-page")}>
                    <span className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--c-primary)]" checked={sel.has(x.id)} onChange={() => toggle(x.id)} /><span><b>{x.code}</b> · {x.name}</span></span>
                    <span className="shrink-0 text-xs text-ink-muted">{fmtMoney(x.price)}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <aside className="card h-fit space-y-4 lg:sticky lg:top-4">
        <h2 className="card-title">{t("lab.selected")}: {sel.size}</h2>
        <ul className="max-h-60 space-y-1 overflow-auto text-sm">{tests.filter((x) => sel.has(x.id)).map((x) => <li key={x.id} className="flex justify-between"><span>{x.name}</span><span className="text-ink-muted">{fmtMoney(x.price)}</span></li>)}</ul>
        <div className="flex justify-between border-t border-divider pt-3 font-semibold"><span>{t("finance.total")}</span><span>{fmtMoney(totalCents / 100)}</span></div>
        <Textarea label={t("common.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} />
        {canBill && <Checkbox label={t("lab.bill")} checked={bill} onChange={(e) => setBill(e.target.checked)} />}
        <SubmitButton busy={busy} disabled={!patient || sel.size === 0} className="btn-primary w-full justify-center" onClick={submit}><Send size={16} />{t("lab.newOrder")}</SubmitButton>
      </aside>
    </div>
  );
}
