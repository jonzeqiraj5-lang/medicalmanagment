"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { X, Loader2, Search, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import clsx from "clsx";
import { useT } from "./providers";

/* ─────────── Modal (verified: radius .8rem, padding 30px, overlay rgba(0,0,0,.4), round teal close) ─────────── */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8" style={{ background: "var(--c-overlay)" }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" className={clsx("w-full rounded-modal bg-white p-6 sm:p-[30px]", wide ? "max-w-4xl" : "max-w-xl")}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-[18px] font-medium text-ink-strong">{title}</h2>
          <button onClick={onClose} aria-label="close" className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-primary-tint text-primary"><X size={16} /></button>
        </div>
        <div>{children}</div>
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

/* ─────────── Form fields ─────────── */
type FieldProps = { label?: ReactNode; error?: string | string[]; hint?: ReactNode; className?: string; required?: boolean; htmlFor?: string };
const errText = (e?: string | string[]) => (Array.isArray(e) ? e[0] : e);

export function Field({ label, error, hint, className, required, htmlFor, children }: FieldProps & { children: ReactNode }) {
  return (
    <div className={className}>
      {label && <label className="label" htmlFor={htmlFor}>{label}{required && <span className="text-red-dark"> *</span>}</label>}
      {children}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="field-error">{errText(error)}</p>}
    </div>
  );
}

export function Input({ label, error, hint, className, ...p }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = p.id ?? auto;
  const inner = p.type === "date" ? <DateInput {...p} id={id} invalid={!!error} /> : p.type === "time" ? <TimeInput {...p} id={id} invalid={!!error} /> : <input className={clsx("input", error && "border-red-dark")} {...p} id={id} aria-invalid={!!error || undefined} />;
  return <Field label={label} error={error} hint={hint} className={className} required={p.required} htmlFor={id}>{inner}</Field>;
}

/* ─────────── Locale-independent date / time inputs ───────────
   Native pickers follow the browser's locale (e.g. MM/DD/YYYY, AM/PM). The clinic convention is
   DD.MM.YYYY and 24-hour time, so these render text fields with that format while exchanging
   ISO values (yyyy-mm-dd, HH:MM) with the rest of the app, exactly like a native input would. */
type DTProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };
const emit = (p: DTProps, value: string) => p.onChange?.({ target: { value, name: p.name ?? "" }, currentTarget: { value, name: p.name ?? "" } } as unknown as React.ChangeEvent<HTMLInputElement>);

export function parseDisplayDate(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/) ?? s.trim().match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1900 || y > 2100) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
const isoToDisplay = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}` : "");

export function DateInput({ invalid, className, ...p }: DTProps) {
  const iso = String(p.value ?? "");
  const [text, setText] = useState(isoToDisplay(iso));
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => { if (parseDisplayDate(text) !== (iso || null)) setText(isoToDisplay(iso)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso]);
  return (
    <div className="relative">
      <input
        className={clsx("input pr-9", invalid && "border-red-dark", className)} inputMode="numeric" placeholder="DD.MM.YYYY" autoComplete="off"
        name={p.name} id={p.id} required={p.required} disabled={p.disabled} aria-label={p["aria-label"]} value={text}
        onChange={(e) => { setText(e.target.value); const v = parseDisplayDate(e.target.value); if (v) emit(p, v); else if (!e.target.value.trim()) emit(p, ""); }}
        onBlur={() => { const v = parseDisplayDate(text); setText(v ? isoToDisplay(v) : text.trim() ? text : ""); }}
      />
      <input ref={picker} type="date" tabIndex={-1} aria-hidden className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0" value={iso} min={p.min} max={p.max}
        onChange={(e) => { setText(isoToDisplay(e.target.value)); emit(p, e.target.value); }} />
      <button type="button" tabIndex={-1} disabled={p.disabled} aria-label="calendar" className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-value hover:text-primary"
        onClick={() => { try { picker.current?.showPicker(); } catch { picker.current?.focus(); } }}><CalendarDays size={16} /></button>
    </div>
  );
}

export function parseDisplayTime(s: string): string | null {
  const t = s.trim();
  const m = t.match(/^(\d{1,2})[:.](\d{2})$/) ?? t.match(/^(\d{2})(\d{2})$/) ?? t.match(/^(\d{1,2})$/);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function TimeInput({ invalid, className, ...p }: DTProps) {
  const val = String(p.value ?? "");
  const [text, setText] = useState(val);
  useEffect(() => { if (parseDisplayTime(text) !== (val || null)) setText(val); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [val]);
  return (
    <input
      className={clsx("input", invalid && "border-red-dark", className)} inputMode="numeric" placeholder="HH:MM" autoComplete="off" maxLength={5}
      name={p.name} id={p.id} required={p.required} disabled={p.disabled} value={text}
      onChange={(e) => { setText(e.target.value); const v = parseDisplayTime(e.target.value); if (v && e.target.value.length >= 4) emit(p, v); }}
      onBlur={() => { const v = parseDisplayTime(text); if (v) { setText(v); emit(p, v); } else setText(val); }}
    />
  );
}

export function Select({ label, error, hint, className, children, ...p }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = p.id ?? auto;
  return <Field label={label} error={error} hint={hint} className={className} required={p.required} htmlFor={id}><select className={clsx("input", error && "border-red-dark")} {...p} id={id}>{children}</select></Field>;
}

export function Textarea({ label, error, hint, className, ...p }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const id = p.id ?? auto;
  return <Field label={label} error={error} hint={hint} className={className} required={p.required} htmlFor={id}><textarea className={clsx("input min-h-[80px]", error && "border-red-dark")} {...p} id={id} /></Field>;
}

export function Checkbox({ label, ...p }: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 rounded-input accent-[var(--c-primary)]" {...p} />
      <span>{label}</span>
    </label>
  );
}

export function SubmitButton({ busy, children, className = "btn-primary", ...p }: { busy?: boolean; children: ReactNode; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={className} {...p} disabled={busy || p.disabled}>
      {busy && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export const Spinner = ({ size = 20 }: { size?: number }) => <Loader2 size={size} className="animate-spin text-primary" />;

/* ─────────── Page header ─────────── */
export function PageHeader({ title, actions, subtitle }: { title: ReactNode; actions?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-h1 font-bold text-teal-dark">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ─────────── Stat tile (verified patient-profile tiles: tinted square icon + value + label) ─────────── */
const TILE = {
  purple: "bg-purple-bg text-purple", teal: "bg-primary-soft text-primary", orange: "bg-orange-bg text-orange",
  green: "bg-green-bg text-green", red: "bg-red-bg text-red", blue: "bg-evt-blue-bg text-evt-title",
} as const;
export type TileColor = keyof typeof TILE;

export function StatTile({ icon, value, label, color, href }: { icon: ReactNode; value: ReactNode; label: ReactNode; color: TileColor; href?: string }) {
  const inner = (
    <div className="flex items-center gap-3">
      <div className={clsx("flex h-12 w-12 shrink-0 items-center justify-center rounded-tile", TILE[color])}>{icon}</div>
      <div className="min-w-0">
        <div className="truncate text-xl font-semibold text-ink-strong">{value}</div>
        <div className="truncate text-xs text-ink-muted">{label}</div>
      </div>
    </div>
  );
  return href ? <Link href={href} className="card block shadow-tile transition-all duration-150 hover:shadow-box">{inner}</Link> : <div className="card shadow-tile">{inner}</div>;
}

/* ─────────── Status badges (all colors from the verified palette) ─────────── */
const BADGE: Record<string, string> = {
  SCHEDULED: "bg-evt-green-bg text-evt-title", CONFIRMED: "bg-evt-blue-bg text-evt-title", ARRIVED: "bg-orange-bg text-orange",
  IN_PROGRESS: "bg-primary-soft text-teal-dark", COMPLETED: "bg-purple-bg text-purple", CANCELLED: "bg-red-bg text-red-dark", NO_SHOW: "bg-th-bg text-ink-muted",
  DRAFT: "bg-th-bg text-ink-muted", FINALIZED: "bg-green-bg text-green", ISSUED: "bg-evt-blue-bg text-evt-title", PARTIALLY_PAID: "bg-orange-bg text-orange",
  PAID: "bg-green-bg text-green", REFUNDED: "bg-purple-bg text-purple", REQUESTED: "bg-evt-blue-bg text-evt-title", SAMPLE_COLLECTED: "bg-evt-green-bg text-evt-title",
  VERIFIED: "bg-green-bg text-green", OPEN: "bg-green-bg text-green", CLOSED: "bg-th-bg text-ink-muted", WAITING: "bg-orange-bg text-orange",
  N: "bg-green-bg text-green", L: "bg-orange-bg text-orange", H: "bg-orange-bg text-orange", LL: "bg-red-bg text-red-dark", HH: "bg-red-bg text-red-dark",
  ACTIVE: "bg-green-bg text-green", INACTIVE: "bg-th-bg text-ink-muted",
};
export function Badge({ value, label }: { value: string; label?: ReactNode }) {
  return <span className={clsx("badge", BADGE[value] ?? "bg-th-bg text-ink-2")}>{label ?? value}</span>;
}

/* ─────────── URL-driven search + pagination ─────────── */
export function useQueryUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (patch: Record<string, string | null | undefined>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) (v == null || v === "" ? q.delete(k) : q.set(k, v));
    if (!("page" in patch)) q.delete("page");
    router.push(`${pathname}?${q.toString()}`);
  };
}

export function SearchBox({ placeholder, param = "q" }: { placeholder: string; param?: string }) {
  const sp = useSearchParams();
  const update = useQueryUpdater();
  const [v, setV] = useState(sp.get(param) ?? "");
  useEffect(() => {
    const id = setTimeout(() => { if ((sp.get(param) ?? "") !== v) update({ [param]: v }); }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <div className="relative w-full max-w-md">
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-value" />
      <input className="input pl-9" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

export function Pagination({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const { t } = useT();
  const update = useQueryUpdater();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return <p className="mt-4 text-xs text-ink-muted">{total} {t("common.results")}</p>;
  return (
    <div className="no-print mt-4 flex items-center justify-between text-sm">
      <span className="text-ink-muted">{total} {t("common.results")} · {t("common.page")} {page} {t("common.of")} {pages}</span>
      <div className="flex gap-2">
        <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}><ChevronLeft size={14} />{t("common.previous")}</button>
        <button className="btn-secondary btn-sm" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>{t("common.next")}<ChevronRight size={14} /></button>
      </div>
    </div>
  );
}

export function Empty({ children }: { children?: ReactNode }) {
  const { t } = useT();
  return <div className="rounded-tile bg-white px-5 py-10 text-center text-sm text-ink-muted shadow-row">{children ?? t("common.noData")}</div>;
}

/** Tabs bound to a URL query parameter (verified style: filled teal active tab, outlined inactive). */
export function QueryTabs({ tabs, param = "tab", current }: { tabs: { key: string; label: ReactNode; icon?: ReactNode }[]; param?: string; current: string }) {
  const update = useQueryUpdater();
  return (
    <div className="no-print mb-5 flex flex-wrap gap-2">
      {tabs.map((tb) => (
        <button key={tb.key} className={clsx("tab", current === tb.key && "tab-active")} onClick={() => update({ [param]: tb.key })}>
          {tb.icon}{tb.label}
        </button>
      ))}
    </div>
  );
}
