"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Unlock, Lock, PlusCircle, MinusCircle } from "lucide-react";
import { api, ApiError } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { Modal, Input, Select, SubmitButton } from "@/components/ui";
import { fmtMoney } from "@/lib/format";

type Mode = "" | "open" | "close" | "income" | "expense";
const CATS = ["SUPPLIES", "RENT", "UTILITIES", "SALARIES", "EQUIPMENT", "MAINTENANCE", "OTHER"];

export function CashActions({ state, balance, canExpense }: { state: "NONE" | "OPEN" | "CLOSED" | string; balance: string; canExpense: boolean }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("");
  const [f, setF] = useState({ amount: "", description: "", category: "OTHER", supplier: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const open = (m: Mode) => { setMode(m); setErrors({}); setF({ amount: m === "close" ? Number(balance).toFixed(2).replace(".", ",") : "", description: "", category: "OTHER", supplier: "" }); };
  async function submit() {
    setBusy(true); setErrors({});
    try {
      const body = mode === "open" ? { action: "open", openingBalance: f.amount } : mode === "close" ? { action: "close", countedCash: f.amount } : mode === "income" ? { action: "income", amount: f.amount, description: f.description } : { action: "expense", amount: f.amount, description: f.description, category: f.category, supplier: f.supplier };
      await api("/api/cash", { body });
      notify("success", t("common.saved")); setMode(""); router.refresh();
    } catch (e) { if (e instanceof ApiError && e.fields) setErrors(e.fields); fail(e); } finally { setBusy(false); }
  }
  const title = { open: t("finance.cash.openRegister"), close: t("finance.cash.closeRegister"), income: t("finance.cash.addIncome"), expense: t("finance.cash.addExpense"), "": "" }[mode];
  return <>
    {state === "NONE" && <button className="btn-cash" onClick={() => open("open")}><Unlock size={16} />{t("finance.cash.openRegister")}</button>}
    {state === "OPEN" && <>
      <button className="btn-cash" onClick={() => open("income")}><PlusCircle size={16} />{t("finance.cash.addIncome")}</button>
      {canExpense && <button className="btn-orange" onClick={() => open("expense")}><MinusCircle size={16} />{t("finance.cash.addExpense")}</button>}
      <button className="btn-slate" onClick={() => open("close")}><Lock size={16} />{t("finance.cash.closeRegister")}</button>
    </>}
    {mode && (
      <Modal open onClose={() => setMode("")} title={title} footer={<><button className="btn-secondary" onClick={() => setMode("")}>{t("common.cancel")}</button><SubmitButton busy={busy} onClick={submit}>{t("common.save")}</SubmitButton></>}>
        <div className="grid gap-4">
          {mode === "close" && <p className="text-sm">{t("finance.cash.balance")}: <b>{fmtMoney(balance)}</b></p>}
          <Input label={mode === "open" ? t("finance.cash.opening") : mode === "close" ? t("finance.cash.counted") : `${t("common.amount")} (€)`} required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} error={errors.amount ?? errors.openingBalance ?? errors.countedCash} />
          {mode === "close" && f.amount && <p className="text-sm">{t("finance.cash.difference")}: <b>{fmtMoney((Math.round(Number(f.amount.replace(",", ".")) * 100) - Math.round(Number(balance) * 100)) / 100)}</b></p>}
          {(mode === "income" || mode === "expense") && <Input label={t("finance.cash.entry")} required value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} error={errors.description} />}
          {mode === "expense" && <>
            <Select label={t("common.category")} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{t(`finance.expenseCats.${c}`)}</option>)}</Select>
            <Input label={t("finance.supplier")} value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} />
          </>}
        </div>
      </Modal>
    )}
  </>;
}
