"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { Modal, Input, Select, SubmitButton } from "@/components/ui";

const CATS = ["SUPPLIES", "RENT", "UTILITIES", "SALARIES", "EQUIPMENT", "MAINTENANCE", "OTHER"];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function ExpenseActions() {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const blank = { category: "SUPPLIES", description: "", supplier: "", amount: "", method: "BANK_TRANSFER", spentAt: today() };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setErrors({});
    try { await api("/api/expenses", { body: f }); notify("success", t("common.saved")); setOpen(false); setF(blank); router.refresh(); }
    catch (e) { if (e instanceof ApiError && e.fields) setErrors(e.fields); fail(e); } finally { setBusy(false); }
  }
  return <>
    <button className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} />{t("finance.expensesAdd")}</button>
    <Modal open={open} onClose={() => setOpen(false)} title={t("finance.expensesAdd")} footer={<><button className="btn-secondary" onClick={() => setOpen(false)}>{t("common.cancel")}</button><SubmitButton busy={busy} onClick={save}>{t("common.save")}</SubmitButton></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t("common.category")} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{t(`finance.expenseCats.${c}`)}</option>)}</Select>
        <Input label={t("common.date")} type="date" required value={f.spentAt} onChange={(e) => setF({ ...f, spentAt: e.target.value })} error={errors.spentAt} />
        <Input className="sm:col-span-2" label={t("common.description")} required value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} error={errors.description} />
        <Input label={t("finance.supplier")} value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} />
        <Input label={`${t("common.amount")} (€)`} required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} error={errors.amount} />
        <Select label={t("common.method")} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
          {["BANK_TRANSFER", "CARD", "CASH"].map((m) => <option key={m} value={m}>{t(`finance.methods.${m}`)}</option>)}
        </Select>
        {f.method === "CASH" && <p className="text-xs text-ink-muted sm:col-span-2">{t("finance.expenseCashHint")}</p>}
      </div>
    </Modal>
  </>;
}

export function DeleteExpense({ id }: { id: string }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  return (
    <button className="btn-icon text-red-dark" aria-label={t("common.delete")} onClick={async () => {
      if (!(await confirm(t("common.confirm"), { danger: true }))) return;
      try { await api(`/api/expenses/${id}`, { method: "DELETE" }); notify("success", t("common.deleted")); router.refresh(); } catch (e) { fail(e); }
    }}><Trash2 size={16} /></button>
  );
}
