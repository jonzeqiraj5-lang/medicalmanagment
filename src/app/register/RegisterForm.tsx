"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useT } from "@/components/providers";
import { api, ApiError } from "@/lib/client";

type Fields = { firstName: string; lastName: string; username: string; email: string; phone: string; password: string; confirm: string };

export function RegisterForm() {
  const { t } = useT();
  const [f, setF] = useState<Fields>({ firstName: "", lastName: "", username: "", email: "", phone: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({}); setError(null);
    if (f.password !== f.confirm) { setErrors({ confirm: "auth.pwMismatch" }); return; }
    setBusy(true);
    try {
      const { confirm: _c, ...payload } = f;
      await api("/api/auth/register", { body: payload });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = (err as unknown as { fields?: Record<string, string[]> }).fields;
        if (fields) setErrors(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v?.[0]?.includes(".") ? v[0] : "common.error"])));
        else setError(err.code.includes(".") ? err.code : "common.error");
      } else setError("common.error");
    }
    setBusy(false);
  }

  const input = (k: keyof Fields, label: string, type = "text", autoComplete?: string, required = true) => (
    <div>
      <label className="label" htmlFor={k}>{t(label)}</label>
      <input id={k} type={type} className="input py-2.5" autoComplete={autoComplete} value={f[k]} onChange={set(k)} required={required} />
      {errors[k] && <p className="mt-1 text-sm text-red-dark">{t(errors[k])}</p>}
    </div>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand px-4 py-8">
      <div className="w-full max-w-[540px] rounded-login bg-white px-6 py-8 shadow-login sm:px-12">
        <div className="mb-3 flex justify-center"><Logo /></div>
        <p className="mb-2 text-center text-[22px] text-ink-strong">{t("auth.registerTitle")}</p>
        {done ? (
          <div className="space-y-6 text-center">
            <CheckCircle2 size={44} className="mx-auto text-primary" />
            <p className="text-ink-strong">{t("auth.registered")}</p>
            <a href="/login" className="block w-full rounded-input bg-primary-link py-3 font-medium text-white hover:bg-primary-hover">{t("auth.signIn")}</a>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p className="mb-4 text-center text-sm text-ink-muted">{t("auth.registerHint")}</p>
            <div className="grid grid-cols-2 gap-3">
              {input("firstName", "auth.firstName", "text", "given-name")}
              {input("lastName", "auth.lastName", "text", "family-name")}
            </div>
            {input("username", "auth.username", "text", "username")}
            <p className="-mt-2 text-xs text-ink-muted">{t("auth.usernameRule")}</p>
            {input("email", "auth.email", "email", "email", false)}
            {input("phone", "auth.phone", "tel", "tel", false)}
            {input("password", "auth.password", "password", "new-password")}
            <p className="-mt-2 text-xs text-ink-muted">{t("auth.pwPolicy")}</p>
            {input("confirm", "auth.confirmPassword", "password", "new-password")}
            {error && <p role="alert" className="rounded-input bg-red-bg px-3 py-2 text-sm text-red-dark">{t(error)}</p>}
            <button type="submit" disabled={busy} className="mt-2 flex w-full items-center justify-center gap-2 rounded-input bg-primary-link py-3 font-medium text-white hover:bg-primary-hover disabled:opacity-60">
              {busy && <Loader2 size={18} className="animate-spin" />}{t("auth.register")}
            </button>
            <a href="/login" className="block pt-2 text-center text-[14px] font-medium text-primary-link">{t("auth.haveAccount")}</a>
          </form>
        )}
      </div>
    </div>
  );
}
