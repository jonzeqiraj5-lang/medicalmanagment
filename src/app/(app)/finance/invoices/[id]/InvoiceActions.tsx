"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wallet, Undo2, XCircle } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { Modal, Input, Select, Textarea, SubmitButton } from "@/components/ui";
import { fmtMoney } from "@/lib/format";

export function InvoiceActions({ id, status, due, net, can }: { id: string; status: string; due: string; net: string; can: { pay: boolean; refund: boolean; cancel: boolean } }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [mode, setMode] = useState<"" | "PAYMENT" | "REFUND" | "CANCEL">("");
  const [f, setF] = useState({ amount: "", method: "CASH", reference: "", notes: "", reason: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  if (status === "CANCELLED") return null;
  const open = (m: typeof mode) => { setMode(m); setErrors({}); setF({ amount: m === "PAYMENT" ? due : m === "REFUND" ? net : "", method: "CASH", reference: "", notes: "", reason: "" }); };

  async function submit() {
    setBusy(true); setErrors({});
    try {
      if (mode === "CANCEL") await api(`/api/invoices/${id}`, { method: "PATCH", body: { action: "cancel", reason: f.reason } });
      else {
        const r = await api<{ id: string }>(`/api/invoices/${id}/payments`, { body: { type: mode, amount: f.amount, method: f.method, reference: f.reference, notes: f.notes } });
        window.open(`/api/pdf/receipt/${r.id}`, "_blank", "noopener");
      }
      notify("success", t("common.saved")); setMode(""); router.refresh();
    } catch (e) { if (e instanceof ApiError && e.fields) setErrors(e.fields); fail(e); } finally { setBusy(false); }
  }

  return <>
    {can.pay && Number(due) > 0 && <button className="btn-cash" onClick={() => open("PAYMENT")}><Wallet size={16} />{t("finance.addPayment")}</button>}
    {can.refund && Number(net) > 0 && <button className="btn-secondary" onClick={() => open("REFUND")}><Undo2 size={16} />{t("finance.addRefund")}</button>}
    {can.cancel && Number(net) <= 0 && <button className="btn-danger" onClick={() => open("CANCEL")}><XCircle size={16} />{t("finance.cancelInvoice")}</button>}
    {mode && (
      <Modal open onClose={() => setMode("")} title={mode === "CANCEL" ? t("finance.cancelInvoice") : mode === "REFUND" ? t("finance.addRefund") : t("finance.addPayment")}
        footer={<><button className="btn-secondary" onClick={() => setMode("")}>{t("common.cancel")}</button><SubmitButton busy={busy} className={mode === "CANCEL" ? "btn-danger" : "btn-primary"} onClick={submit}>{t("common.save")}</SubmitButton></>}>
        {mode === "CANCEL" ? <Textarea label={t("finance.cancelReason")} required value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} error={errors.reason} /> : (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="text-sm text-ink-muted sm:col-span-2">{mode === "PAYMENT" ? `${t("finance.amountDue")}: ${fmtMoney(due)}` : `${t("finance.paid")}: ${fmtMoney(net)}`}</p>
            <Input label={`${t("common.amount")} (€)`} required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} error={errors.amount} />
            <Select label={t("common.method")} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
              {["CASH", "CARD", "BANK_TRANSFER"].map((m) => <option key={m} value={m}>{t(`finance.methods.${m}`)}</option>)}
            </Select>
            <Input className="sm:col-span-2" label={t("common.reference")} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
            <Textarea className="sm:col-span-2" label={t("common.notes")} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
            {f.method === "CASH" && <p className="text-xs text-ink-muted sm:col-span-2">{t("finance.cash.note")}</p>}
          </div>
        )}
      </Modal>
    )}
  </>;
}
