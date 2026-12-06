"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TestTube2, Save, BadgeCheck, XCircle } from "lucide-react";
import clsx from "clsx";
import { api } from "@/lib/client";
import { useT, useToast, useConfirm } from "@/components/providers";
import { SubmitButton, Badge } from "@/components/ui";
import { flagFor } from "@/lib/labFlags";

type Range = { low: string | null; high: string | null; criticalLow: string | null; criticalHigh: string | null; text: string | null };
type Row = { id: string; labTestId: string; code: string; name: string; category: string; unit: string | null; value: string; comment: string; flag: string | null; range: Range | null };
const toNum = (s: string) => { const v = s.trim().replace(",", "."); return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null; };

export function LabResults({ id, status, rows, notes: n0, can }: { id: string; status: string; rows: Row[]; notes: string; can: { results: boolean; verify: boolean; cancel: boolean } }) {
  const { t } = useT();
  const { notify, fail } = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, { value: string; comment: string }>>(Object.fromEntries(rows.map((r) => [r.labTestId, { value: r.value, comment: r.comment }])));
  const [notes, setNotes] = useState(n0);
  const [busy, setBusy] = useState("");
  const locked = status === "VERIFIED" || status === "CANCELLED";
  const editable = can.results && !locked && status !== "REQUESTED";

  const liveFlag = (r: Row) => {
    const v = toNum(vals[r.labTestId]?.value ?? "");
    if (v == null || !r.range) return null;
    return flagFor(v, r.range);
  };
  const run = async (key: string, body: unknown, ok = "common.saved") => {
    setBusy(key);
    try { await api(`/api/lab/orders/${id}`, { method: "PATCH", body }); notify("success", t(ok)); router.refresh(); } catch (e) { fail(e); } finally { setBusy(""); }
  };
  let cat = "";
  return (
    <div className="card p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider p-4">
        <h2 className="card-title">{t("lab.results")}</h2>
        <div className="flex flex-wrap gap-2">
          {status === "REQUESTED" && can.results && <SubmitButton busy={busy === "collect"} onClick={() => run("collect", { action: "collect" })}><TestTube2 size={16} />{t("lab.collect")}</SubmitButton>}
          {editable && <SubmitButton className="btn-outline" busy={busy === "save"} onClick={() => run("save", { action: "results", notes, results: Object.entries(vals).map(([labTestId, v]) => ({ labTestId, ...v })) })}><Save size={16} />{t("lab.saveResults")}</SubmitButton>}
          {status === "COMPLETED" && can.verify && <SubmitButton busy={busy === "verify"} onClick={async () => { if (await confirm(t("lab.verifyConfirm"))) run("verify", { action: "verify" }); }}><BadgeCheck size={16} />{t("lab.verify")}</SubmitButton>}
          {!locked && can.cancel && <SubmitButton className="btn-danger" busy={busy === "cancel"} onClick={async () => { if (await confirm(t("common.confirm"), { danger: true })) run("cancel", { action: "cancel" }); }}><XCircle size={16} />{t("lab.cancelOrder")}</SubmitButton>}
        </div>
      </div>
      {status === "REQUESTED" && <p className="m-4 rounded-tile bg-orange-bg px-4 py-2 text-sm text-orange">{t("lab.collectFirst")}</p>}
      <div className="overflow-x-auto">
        <table className="table">
          <thead><tr><th>{t("lab.test")}</th><th className="w-40">{t("lab.value")}</th><th>{t("lab.unit")}</th><th>{t("lab.reference")}</th><th>{t("lab.flag")}</th><th>{t("common.notes")}</th></tr></thead>
          <tbody>
            {rows.flatMap((r) => {
              const out = [];
              if (r.category !== cat) { cat = r.category; out.push(<tr key={`c-${cat}`}><td colSpan={6} className="bg-primary-tint text-xs font-bold uppercase text-teal-dark">{cat}</td></tr>); }
              const flag = editable ? liveFlag(r) : r.flag;
              const ref = r.range ? r.range.text ?? `${r.range.low ?? ""} – ${r.range.high ?? ""}` : "—";
              out.push(
                <tr key={r.id}>
                  <td><b>{r.code}</b> · {r.name}</td>
                  <td>{editable
                    ? <input className={clsx("input py-1", flag && flag !== "N" && (flag.length === 2 ? "border-red text-red-dark font-bold" : "border-orange text-orange font-semibold"))} value={vals[r.labTestId]?.value ?? ""} aria-label={r.name}
                        onChange={(e) => setVals({ ...vals, [r.labTestId]: { ...vals[r.labTestId], value: e.target.value } })} />
                    : <span className={clsx(flag && flag !== "N" && "font-bold text-red-dark")}>{r.value || "—"}</span>}</td>
                  <td>{r.unit ?? ""}</td>
                  <td className="text-sm text-ink-2">{ref}</td>
                  <td>{flag ? <Badge value={flag} label={t(`lab.flags.${flag}`)} /> : ""}</td>
                  <td>{editable ? <input className="input py-1" value={vals[r.labTestId]?.comment ?? ""} aria-label={`${r.name} ${t("common.notes")}`} onChange={(e) => setVals({ ...vals, [r.labTestId]: { ...vals[r.labTestId], comment: e.target.value } })} /> : r.comment}</td>
                </tr>,
              );
              return out;
            })}
          </tbody>
        </table>
      </div>
      <div className="p-4">
        <label className="label" htmlFor="lab-notes">{t("common.notes")}</label>
        <textarea id="lab-notes" className="input min-h-[60px]" value={notes} disabled={!editable} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </div>
  );
}
