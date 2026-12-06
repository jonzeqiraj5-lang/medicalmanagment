"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { SubmitButton } from "@/components/ui";

export function ExamActions({ id, status, canFinalize, canCancel }: { id: string; status: string; canFinalize: boolean; canCancel: boolean }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (status !== "DRAFT") return null;
  const run = async (fn: () => Promise<unknown>, msg: string, confirmKey: string) => {
    if (!(await confirm(t(confirmKey)))) return;
    setBusy(true);
    try { await fn(); notify("success", t(msg)); router.refresh(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return <>
    {canCancel && <SubmitButton className="btn-danger" busy={busy} onClick={() => run(() => api(`/api/examinations/${id}`, { method: "DELETE" }), "common.saved", "common.confirm")}><XCircle size={16} />{t("exams.cancelDraft")}</SubmitButton>}
    {canFinalize && <SubmitButton busy={busy} onClick={() => run(() => api(`/api/examinations/${id}/finalize`, { method: "POST" }), "exams.finalizedOk", "exams.finalizeConfirm")}><CheckCircle2 size={16} />{t("common.finalize")}</SubmitButton>}
  </>;
}
