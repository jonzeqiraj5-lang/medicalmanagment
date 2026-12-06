"use client";

import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { Modal, SubmitButton, Spinner, Empty } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

type Q = { pending: number; sent: number; provider: string; items: { id: string; scheduledFor: string; appointment: { startsAt: string; patient: { firstName: string; lastName: string } } | null }[] };

export function RemindersPanel({ onClose, canWrite }: { onClose: () => void; canWrite: boolean }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const [q, setQ] = useState<Q | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<Q>("/api/notifications/dispatch").then(setQ).catch(fail), [fail]);
  useEffect(() => { load(); }, [load]);
  async function dispatch() {
    setBusy(true);
    try { const r = await api<{ sent: number }>("/api/notifications/dispatch", { method: "POST" }); notify("success", `${t("appointments.sent")}: ${r.sent}`); load(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={t("appointments.reminders")} footer={canWrite && <SubmitButton busy={busy} onClick={dispatch}><Send size={16} />{t("appointments.dispatch")}</SubmitButton>}>
      {!q ? <Spinner /> : <>
        <div className="mb-3 grid grid-cols-2 gap-3">
          <div className="rounded-tile bg-orange-bg p-3 text-center"><div className="text-xl font-semibold text-orange">{q.pending}</div><div className="text-xs">{t("appointments.pending")}</div></div>
          <div className="rounded-tile bg-green-bg p-3 text-center"><div className="text-xl font-semibold text-green">{q.sent}</div><div className="text-xs">{t("appointments.sent")}</div></div>
        </div>
        <p className="mb-3 text-xs text-ink-muted">{t("appointments.smsNote", { p: q.provider })} {t("appointments.noConsent")}</p>
        {!q.items.length ? <Empty /> : (
          <table className="table">
            <thead><tr><th>{t("common.patient")}</th><th>{t("appointments.title")}</th><th>{t("appointments.reminder")}</th></tr></thead>
            <tbody>{q.items.map((n) => <tr key={n.id}><td>{n.appointment ? `${n.appointment.patient.firstName} ${n.appointment.patient.lastName}` : "—"}</td><td>{n.appointment ? fmtDateTime(n.appointment.startsAt) : "—"}</td><td>{fmtDateTime(n.scheduledFor)}</td></tr>)}</tbody>
          </table>
        )}
      </>}
    </Modal>
  );
}
