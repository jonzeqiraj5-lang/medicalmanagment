"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
import { dicts, translate, type Locale, type T } from "@/lib/i18n";
import { errorKey } from "@/lib/client";

const I18nCtx = createContext<{ locale: Locale; t: T }>({ locale: "sq", t: (k) => k });
export const useT = () => useContext(I18nCtx);

type ToastKind = "success" | "error" | "warning" | "info";
type Toast = { id: number; kind: ToastKind; msg: string };
const ToastCtx = createContext<{ notify: (kind: ToastKind, msg: string) => void; fail: (e: unknown) => void }>({ notify: () => {}, fail: () => {} });
export const useToast = () => useContext(ToastCtx);

/** In-app confirmation dialog (replaces window.confirm): `if (!(await confirm(text))) return;` */
const ConfirmCtx = createContext<(msg: string, opts?: { danger?: boolean }) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

// Notification colors follow the toastr defaults loaded by the verified sign-in page.
const KIND: Record<ToastKind, { cls: string; Icon: typeof Info }> = {
  success: { cls: "bg-toast-success", Icon: CheckCircle2 },
  error: { cls: "bg-toast-error", Icon: XCircle },
  warning: { cls: "bg-toast-warning", Icon: AlertTriangle },
  info: { cls: "bg-toast-info", Icon: Info },
};

export function Providers({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = useMemo<T>(() => (key, vars) => translate(dicts[locale], key, vars), [locale]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const notify = useCallback((kind: ToastKind, msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts, { id, kind, msg }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 4500);
  }, []);
  const fail = useCallback((e: unknown) => notify("error", t(errorKey(e))), [notify, t]);
  const [ask, setAsk] = useState<{ msg: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirm = useCallback((msg: string, opts?: { danger?: boolean }) => new Promise<boolean>((resolve) => setAsk({ msg, danger: opts?.danger, resolve })), []);
  const answer = (v: boolean) => { ask?.resolve(v); setAsk(null); };

  return (
    <I18nCtx.Provider value={{ locale, t }}>
      <ToastCtx.Provider value={{ notify, fail }}>
       <ConfirmCtx.Provider value={confirm}>
        {children}
        {ask && (
          <div className="no-print fixed inset-0 z-[90] flex items-center justify-center p-4" style={{ background: "var(--c-overlay)" }} onKeyDown={(e) => e.key === "Escape" && answer(false)}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="kj-confirm" className="w-full max-w-md rounded-modal bg-white p-6 shadow-dropdown">
              <p id="kj-confirm" className="mb-6 text-sm text-ink-strong">{ask.msg}</p>
              <div className="flex justify-end gap-2">
                <button className="btn-secondary" onClick={() => answer(false)}>{t("common.cancel")}</button>
                <button autoFocus className={ask.danger ? "btn-danger" : "btn-primary"} onClick={() => answer(true)}>{t("common.yes")}</button>
              </div>
            </div>
          </div>
        )}
        <div className="no-print fixed right-4 top-4 z-[100] flex w-80 flex-col gap-2" role="status" aria-live="polite">
          {toasts.map(({ id, kind, msg }) => {
            const { cls, Icon } = KIND[kind];
            return (
              <div key={id} className={`${cls} flex items-start gap-2 rounded-input px-4 py-3 text-sm text-white shadow-dropdown`}>
                <Icon size={18} className="mt-0.5 shrink-0" />
                <span className="flex-1">{msg}</span>
                <button onClick={() => setToasts((ts) => ts.filter((x) => x.id !== id))} aria-label="close"><X size={16} /></button>
              </div>
            );
          })}
        </div>
       </ConfirmCtx.Provider>
      </ToastCtx.Provider>
    </I18nCtx.Provider>
  );
}
