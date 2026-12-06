"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, XCircle } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { SubmitButton } from "@/components/ui";

export function RxActions({ id, status, canApprove, canCancel }: { id: string; status: string; canApprove: boolean; canCancel: boolean }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (status !== "DRAFT") return null;
  const run = async (msgKey: string, okKey: string, fn: () => Promise<unknown>, danger = false) => {
    if (!(await confirm(t(msgKey), { danger }))) return;
    setBusy(true);
    try { await fn(); notify("success", t(okKey)); router.refresh(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return <>
    {canCancel && <SubmitButton className="btn-danger" busy={busy} onClick={() => run("common.confirm", "common.saved", () => api(`/api/prescriptions/${id}`, { method: "DELETE" }), true)}><XCircle size={16} />{t("rx.cancel")}</SubmitButton>}
    {canApprove && <SubmitButton busy={busy} onClick={() => run("rx.approveConfirm", "rx.approved", () => api(`/api/prescriptions/${id}/finalize`, { method: "POST", body: { attest: true } }))}><ShieldCheck size={16} />{t("rx.approve")}</SubmitButton>}
  </>;
}
