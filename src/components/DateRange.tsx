"use client";

import { useState } from "react";
import { useT } from "./providers";
import { useQueryUpdater, DateInput } from "./ui";

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Date-range filter bound to ?from=&to= with quick presets. */
export function DateRange({ from, to }: { from: string; to: string }) {
  const { t } = useT();
  const update = useQueryUpdater();
  const [f, setF] = useState(from);
  const [tt, setT] = useState(to);
  const now = new Date();
  const presets: [string, Date, Date][] = [
    [t("common.today"), now, now],
    [t("common.week"), new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)), now],
    [t("common.month"), new Date(now.getFullYear(), now.getMonth(), 1), now],
    [t("common.year"), new Date(now.getFullYear(), 0, 1), now],
  ];
  return (
    <div className="no-print flex flex-wrap items-end gap-2">
      <div className="flex rounded-input border border-btn2-border bg-white">
        {presets.map(([label, a, b]) => (
          <button key={label} className="px-3 py-2 text-xs text-ink-2 hover:bg-primary-tint hover:text-primary" onClick={() => { setF(iso(a)); setT(iso(b)); update({ from: iso(a), to: iso(b) }); }}>{label}</button>
        ))}
      </div>
      <label className="w-36 text-xs text-ink-muted">{t("common.from")}<DateInput className="mt-0.5 py-1.5" value={f} onChange={(e) => setF(e.target.value)} /></label>
      <label className="w-36 text-xs text-ink-muted">{t("common.to")}<DateInput className="mt-0.5 py-1.5" value={tt} onChange={(e) => setT(e.target.value)} /></label>
      <button className="btn-slate" onClick={() => update({ from: f, to: tt })}>{t("common.apply")}</button>
    </div>
  );
}
