"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { Input, Select, Textarea, SubmitButton } from "@/components/ui";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { fmtMoney } from "@/lib/format";

type Svc = { id: string; code: string; name: string; price: string; departmentId: string | null };
export type Line = { serviceId: string; description: string; quantity: string; unitPrice: string; discountPct: string; departmentId: string };

/* Exact client-side preview in integer cents (the server recomputes with decimal arithmetic). */
const cents = (s: string) => { const v = s.trim().replace(",", "."); return /^-?\d+(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : 0; };
const lineCents = (l: Line) => { const q = Number(l.quantity.replace(",", ".")) || 0; const gross = Math.round(q * cents(l.unitPrice)); return gross - Math.round((gross * (Number(l.discountPct.replace(",", ".")) || 0)) / 100); };

export function InvoiceForm({ invoiceId, patient: p0, doctors, services, vat, initial }: {
  invoiceId?: string; patient: PickedPatient | null; doctors: { id: string; name: string }[]; services: Svc[]; vat: { enabled: boolean; rate: string };
  initial: { doctorId?: string; issueDate?: string; dueDate?: string; invoiceDiscount?: string; notes?: string; items?: Line[] };
}) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [patient, setPatient] = useState(p0);
  const [f, setF] = useState({ doctorId: initial.doctorId ?? "", issueDate: initial.issueDate ?? "", dueDate: initial.dueDate ?? "", invoiceDiscount: initial.invoiceDiscount ?? "0", notes: initial.notes ?? "" });
  const [items, setItems] = useState<Line[]>(initial.items?.length ? initial.items : []);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const upd = (i: number, patch: Partial<Line>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const addSvc = (id: string) => { const s = services.find((x) => x.id === id); if (s) setItems([...items, { serviceId: s.id, description: s.name, quantity: "1", unitPrice: s.price, discountPct: "0", departmentId: s.departmentId ?? "" }]); };

  const totals = useMemo(() => {
    const gross = items.reduce((s, l) => s + Math.round((Number(l.quantity.replace(",", ".")) || 0) * cents(l.unitPrice)), 0);
    const net = items.reduce((s, l) => s + lineCents(l), 0);
    const extra = Math.min(cents(f.invoiceDiscount), net);
    const taxable = net - extra;
    const tax = vat.enabled ? Math.round((taxable * Number(vat.rate)) / 100) : 0;
    return { gross, disc: gross - net + extra, tax, total: taxable + tax };
  }, [items, f.invoiceDiscount, vat]);

  async function save() {
    setBusy(true); setErrors({});
    try {
      const payload = { ...f, patientId: patient?.id ?? "", issueDate: f.issueDate || null, dueDate: f.dueDate || null, doctorId: f.doctorId || null, items };
      let id = invoiceId;
      if (id) await api(`/api/invoices/${id}`, { method: "PUT", body: payload });
      else id = (await api<{ id: string }>("/api/invoices", { body: payload })).id;
      notify("success", t("common.saved"));
      router.push(`/finance/invoices/${id}`); router.refresh();
    } catch (e) { if (e instanceof ApiError && e.fields) setErrors(e.fields); fail(e); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <div className="card grid gap-4 md:grid-cols-4">
        <div className="md:col-span-2"><PatientPicker value={patient} onChange={setPatient} required disabled={!!invoiceId} error={errors.patientId} /></div>
        <Select label={t("common.doctor")} value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })}><option value="">—</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" label={t("finance.issueDate")} value={f.issueDate} onChange={(e) => setF({ ...f, issueDate: e.target.value })} />
          <Input type="date" label={t("finance.dueDate")} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
        </div>
      </div>
      <div className="card p-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-divider p-4">
          <Select className="min-w-[280px] flex-1" label={t("finance.fromCatalog")} value="" onChange={(e) => addSvc(e.target.value)}>
            <option value="">{t("common.select")}</option>{services.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name} — {fmtMoney(s.price)}</option>)}
          </Select>
          <button className="btn-outline" onClick={() => setItems([...items, { serviceId: "", description: "", quantity: "1", unitPrice: "0", discountPct: "0", departmentId: "" }])}><Plus size={16} />{t("finance.addLine")}</button>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>{t("finance.service")}</th><th className="w-24">{t("common.quantity")}</th><th className="w-32">{t("finance.unitPrice")}</th><th className="w-28">{t("finance.discount")}</th><th className="w-32 text-right">{t("finance.lineTotal")}</th><th className="w-10" /></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-ink-muted">{t("common.noData")}</td></tr>}
              {items.map((l, i) => (
                <tr key={i}>
                  <td><input className="input py-1" value={l.description} onChange={(e) => upd(i, { description: e.target.value })} aria-label={t("finance.service")} /></td>
                  <td><input className="input py-1" inputMode="decimal" value={l.quantity} onChange={(e) => upd(i, { quantity: e.target.value })} aria-label={t("common.quantity")} /></td>
                  <td><input className="input py-1" inputMode="decimal" value={l.unitPrice} onChange={(e) => upd(i, { unitPrice: e.target.value })} aria-label={t("finance.unitPrice")} /></td>
                  <td><input className="input py-1" inputMode="decimal" value={l.discountPct} onChange={(e) => upd(i, { discountPct: e.target.value })} aria-label={t("finance.discount")} /></td>
                  <td className="text-right font-semibold">{fmtMoney(lineCents(l) / 100)}</td>
                  <td><button className="text-ink-value hover:text-red-dark" aria-label={t("common.delete")} onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {errors.items && <p className="field-error px-4">{t("common.validation")}</p>}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="card space-y-4">
          <Input label={t("finance.invoiceDiscount")} inputMode="decimal" value={f.invoiceDiscount} onChange={(e) => setF({ ...f, invoiceDiscount: e.target.value })} error={errors.invoiceDiscount} />
          <Textarea label={t("common.notes")} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </div>
        <div className="card space-y-2 text-sm">
          <div className="flex justify-between"><span>{t("finance.subtotal")}</span><span>{fmtMoney(totals.gross / 100)}</span></div>
          <div className="flex justify-between"><span>{t("finance.discount").replace(" (%)", "")}</span><span>− {fmtMoney(totals.disc / 100)}</span></div>
          <div className="flex justify-between"><span>{t("finance.vat")} {vat.enabled ? `(${Number(vat.rate)}%)` : ""}</span><span>{fmtMoney(totals.tax / 100)}</span></div>
          <p className="text-xs text-ink-muted">{vat.enabled ? t("finance.vatInfo") : t("finance.noVat")}</p>
          <div className="flex justify-between border-t border-divider pt-2 text-lg font-bold text-teal-dark"><span>{t("finance.total")}</span><span>{fmtMoney(totals.total / 100)}</span></div>
          <SubmitButton busy={busy} disabled={!patient || items.length === 0} className="btn-primary mt-3 w-full justify-center" onClick={save}><Save size={16} />{t("common.save")}</SubmitButton>
        </div>
      </div>
    </div>
  );
}
