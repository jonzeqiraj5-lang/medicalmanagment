"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, Globe, Loader2, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useT } from "@/components/providers";
import { api, ApiError } from "@/lib/client";

export function LoginForm() {
  const { t, locale } = useT();
  const sp = useSearchParams();
  const [step, setStep] = useState<"password" | "mfa">("password");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(sp.get("expired") ? "common.sessionExpired" : null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (step === "password") {
        const r = await api<{ mfa: boolean }>("/api/auth/login", { body: { username, password } });
        if (r.mfa) { setStep("mfa"); setBusy(false); return; }
      } else {
        await api("/api/auth/2fa", { body: { code } });
      }
      window.location.href = "/dashboard";
    } catch (err) {
      setError(err instanceof ApiError && err.code.includes(".") ? err.code : "common.error");
      setBusy(false);
    }
  }

  async function lang(l: "sq" | "en") {
    await api("/api/locale", { body: { locale: l } });
    window.location.reload();
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-brand px-4">
      <div className="absolute left-2 top-2 flex items-center gap-1 text-[15px] text-white">
        <Globe size={22} className="mr-1" />
        {(["sq", "en"] as const).map((l) => (
          <button key={l} onClick={() => lang(l)} className={`rounded-input px-2 py-1 ${locale === l ? "bg-white/20 font-semibold" : "opacity-80 hover:opacity-100"}`}>
            {l === "sq" ? "Shqip" : "English"}
          </button>
        ))}
      </div>

      <div className="w-full max-w-[500px] rounded-login bg-white px-6 py-8 shadow-login sm:px-12">
        <div className="mb-3 flex justify-center"><Logo /></div>
        <p className="mx-auto mb-8 max-w-[260px] text-center text-[22px] text-ink-strong">{step === "password" ? t("auth.title") : t("auth.twoFactor")}</p>

        <form onSubmit={submit} className="space-y-4" autoComplete="on">
          {step === "password" ? (
            <>
              <div>
                <label className="label" htmlFor="username">{t("auth.username")}</label>
                <input id="username" className="input py-3" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>
              <div>
                <label className="label" htmlFor="password">{t("auth.password")}</label>
                <div className="relative">
                  <input id="password" type={show ? "text" : "password"} className="input py-3 pr-12" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-muted" aria-label={t("auth.showPw")}>
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                <p className="mt-2 text-[14px] font-medium text-primary-link">{t("auth.forgot")}</p>
              </div>
            </>
          ) : (
            <div>
              <p className="mb-3 flex items-start gap-2 text-sm text-ink-muted"><ShieldCheck size={18} className="shrink-0 text-primary" />{t("auth.enterCode")}</p>
              <label className="label" htmlFor="code">{t("auth.code")}</label>
              <input id="code" className="input py-3 text-center text-lg tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
            </div>
          )}

          {error && <p role="alert" className="rounded-input bg-red-bg px-3 py-2 text-sm text-red-dark">{t(error)}</p>}

          <button type="submit" disabled={busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-input bg-primary-link py-3 font-medium text-white transition-all duration-300 ease-in hover:bg-primary-hover disabled:opacity-60">
            {busy && <Loader2 size={18} className="animate-spin" />}
            {step === "password" ? t("auth.signIn") : t("auth.verify")}
          </button>
        </form>
        {step === "password" && (
          <a href="/register" className="mt-4 block w-full rounded-input border border-primary-link py-3 text-center font-medium text-primary-link hover:bg-primary-link/5">{t("auth.register")}</a>
        )}
      </div>
    </div>
  );
}
