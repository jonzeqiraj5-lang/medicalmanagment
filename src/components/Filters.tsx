"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { useT } from "./providers";
import { useQueryUpdater, DateInput } from "./ui";

export type FilterDef = { key: string; label: string; type: "select" | "number" | "date" | "text"; options?: { value: string; label: string }[] };

/** Collapsible filter panel bound to URL query parameters. */
export function Filters({ defs }: { defs: FilterDef[] }) {
  const { t } = useT();
  const sp = useSearchParams();
  const update = useQueryUpdater();
  const active = defs.some((d) => sp.get(d.key));
  const [open, setOpen] = useState(active);
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(defs.map((d) => [d.key, sp.get(d.key) ?? ""])));
  return (
    <div className="no-print">
      <button className={active ? "btn-slate" : "btn-secondary"} onClick={() => setOpen((v) => !v)}><SlidersHorizontal size={16} />{t("common.filter")}</button>
      {open && (
        <div className="card mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {defs.map((d) => (
            <label key={d.key} className="text-xs text-ink-muted">
              {d.label}
              {d.type === "select" ? (
                <select className="input mt-1" value={vals[d.key]} onChange={(e) => setVals({ ...vals, [d.key]: e.target.value })}>
                  <option value="">{t("common.all")}</option>
                  {d.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : d.type === "date" ? (
                <div className="mt-1"><DateInput value={vals[d.key]} onChange={(e) => setVals({ ...vals, [d.key]: e.target.value })} /></div>
              ) : (
                <input className="input mt-1" type={d.type} value={vals[d.key]} onChange={(e) => setVals({ ...vals, [d.key]: e.target.value })} />
              )}
            </label>
          ))}
          <div className="col-span-2 flex items-end gap-2 md:col-span-3 xl:col-span-6">
            <button className="btn-slate" onClick={() => update(vals)}>{t("common.apply")}</button>
            <button className="btn-clear text-sm text-teal-label" onClick={() => { const empty = Object.fromEntries(defs.map((d) => [d.key, ""])); setVals(empty); update(empty); }}>{t("common.clear")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExportButtons({ base }: { base: string }) {
  const { t } = useT();
  const sp = useSearchParams();
  const q = sp.toString();
  const href = (fmt: string) => `${base}${base.includes("?") ? "&" : "?"}format=${fmt}${q ? "&" + q : ""}`;
  return (
    <div className="flex gap-2">
      <a className="btn-secondary" href={href("xlsx")}>{t("common.excel")}</a>
      <a className="btn-secondary" href={href("pdf")} target="_blank" rel="noopener">{t("common.pdf")}</a>
    </div>
  );
}
