"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { api } from "@/lib/client";
import { fmtDay } from "@/lib/format";
import { useT } from "./providers";
import { Field } from "./ui";

export type PickedPatient = { id: string; code: string; firstName: string; lastName: string; birthDate?: string | null; phone?: string | null };

/** Type-ahead patient search (minimal fields, server-side scoped to the clinic). */
export function PatientPicker({ value, onChange, label, error, required, disabled }: {
  value: PickedPatient | null; onChange: (p: PickedPatient | null) => void; label?: string; error?: string | string[]; required?: boolean; disabled?: boolean;
}) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<PickedPatient[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(async () => {
      try {
        const r = await api<{ items: PickedPatient[] }>(`/api/patients?q=${encodeURIComponent(q)}`);
        setItems(r.items);
        setActive(0);
      } catch { setItems([]); }
    }, 200);
    return () => clearTimeout(id);
  }, [q, open]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (p: PickedPatient) => { onChange(p); setOpen(false); setQ(""); };

  if (value) {
    return (
      <Field label={label ?? t("common.patient")} required={required} error={error}>
        <div className="input flex items-center justify-between gap-2 bg-primary-tint">
          <span className="truncate"><b>{value.firstName} {value.lastName}</b> <span className="text-ink-muted">· {value.code}{value.birthDate ? ` · ${fmtDay(value.birthDate)}` : ""}</span></span>
          {!disabled && <button type="button" aria-label={t("common.clear")} onClick={() => onChange(null)} className="text-ink-muted hover:text-red-dark"><X size={16} /></button>}
        </div>
      </Field>
    );
  }
  return (
    <Field label={label ?? t("common.patient")} required={required} error={error}>
      <div ref={box} className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-value" />
        <input
          className="input pl-9" value={q} placeholder={t("appointments.searchPatient")} disabled={disabled}
          onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && items[active]) { e.preventDefault(); pick(items[active]); }
          }}
          role="combobox" aria-expanded={open} aria-autocomplete="list"
        />
        {open && items.length > 0 && (
          <ul role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-input border border-input-border bg-white shadow-dropdown">
            {items.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === active}
                className={`cursor-pointer px-3 py-2 text-sm ${i === active ? "bg-primary-tint" : ""}`}
                onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
                <div className="font-medium text-ink-strong">{p.firstName} {p.lastName}</div>
                <div className="text-xs text-ink-muted">{p.code}{p.birthDate ? ` · ${fmtDay(p.birthDate)}` : ""}{p.phone ? ` · ${p.phone}` : ""}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
