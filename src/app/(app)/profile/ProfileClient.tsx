"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldOff, KeyRound } from "lucide-react";
import { api } from "@/lib/client";
import { useT, useToast } from "@/components/providers";
import { useSaver } from "@/components/useSaver";
import { Input, Select, SubmitButton, Badge } from "@/components/ui";

export function ProfileForm({ initial, username, locale, departments, lastLogin }: { initial: { phone: string; email: string }; username: string; locale: string; departments: string; lastLogin: string }) {
  const { t } = useT();
  const router = useRouter();
  const [f, setF] = useState(initial);
  const { busy, errors, run } = useSaver();
  return (
    <div className="card space-y-4">
      <h2 className="card-title">{t("settings.personal")}</h2>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="text-ink-muted">{t("settings.username")}</dt><dd className="font-mono">{username}</dd>
        <dt className="text-ink-muted">{t("settings.departments")}</dt><dd>{departments || "—"}</dd>
        <dt className="text-ink-muted">{t("settings.lastLogin")}</dt><dd>{lastLogin}</dd>
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t("common.email")} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errors.email} />
        <Input label={t("common.phone")} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <Select label={t("nav.language")} value={locale} onChange={async (e) => {
          const l = e.target.value as "sq" | "en";
          await api("/api/locale", { body: { locale: l } });
          router.refresh();
        }}><option value="sq">Shqip</option><option value="en">English</option></Select>
      </div>
      <div className="flex justify-end"><SubmitButton busy={busy} onClick={() => run(() => api("/api/me/profile", { method: "PUT", body: f }))}>{t("common.save")}</SubmitButton></div>
    </div>
  );
}

export function PasswordCard({ changedAt }: { changedAt: string }) {
  const { t } = useT();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const { busy, errors, run, setErrors } = useSaver();
  return (
    <div className="card space-y-4">
      <h2 className="card-title flex items-center gap-2"><KeyRound size={18} />{t("settings.changePassword")}</h2>
      <p className="text-xs text-ink-muted">{t("settings.passwordChangedAt")}: {changedAt}</p>
      <form className="grid gap-4" onSubmit={(e) => e.preventDefault()}>
        <input type="text" autoComplete="username" className="hidden" readOnly />
        <Input label={t("settings.currentPassword")} type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} error={errors.current?.map((k) => t(k))} />
        <Input label={t("settings.newPassword")} type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} error={errors.next?.map((k) => t(k))} hint={t("auth.pwPolicy")} />
        <Input label={t("settings.confirmPassword")} type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} error={errors.confirm?.map((k) => t(k))} />
      </form>
      <div className="flex justify-end">
        <SubmitButton busy={busy} onClick={() => {
          if (f.next !== f.confirm) { setErrors({ confirm: ["auth.pwMismatch"] }); return; }
          run(() => api("/api/me/password", { body: { current: f.current, next: f.next } }), () => setF({ current: "", next: "", confirm: "" }));
        }}>{t("common.save")}</SubmitButton>
      </div>
    </div>
  );
}

export function TwoFactorCard({ enabled, required }: { enabled: boolean; required: boolean }) {
  const { t } = useT();
  const { fail } = useToast();
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const { busy, errors, run } = useSaver();
  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="card-title flex items-center gap-2"><ShieldCheck size={18} />{t("settings.twoFactor")}</h2>
        <Badge value={enabled ? "VERIFIED" : "DRAFT"} label={enabled ? t("common.enabled") : t("common.disabled")} />
      </div>
      <p className="text-sm text-ink-2">{t("settings.twoFactorNote")}</p>
      {!enabled && !setup && <SubmitButton busy={busy} onClick={async () => { try { setSetup(await api("/api/me/2fa/setup", { body: {} })); } catch (e) { fail(e); } }}>{t("settings.enable2fa")}</SubmitButton>}
      {!enabled && setup && (
        <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
          <img src={setup.qr} alt="QR" width={220} height={220} className="rounded-tile border border-divider" />
          <div className="space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5"><li>{t("settings.2faStep1")}</li><li>{t("settings.2faStep2")}</li></ol>
            <div className="text-xs text-ink-muted">{t("settings.2faManual")}: <code className="break-all font-mono">{setup.secret}</code></div>
            <Input label={t("auth.code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={errors.code?.map((k) => t(k))} />
            <SubmitButton busy={busy} onClick={() => run(() => api("/api/me/2fa/enable", { body: { code } }), () => { setSetup(null); setCode(""); })}>{t("settings.confirm2fa")}</SubmitButton>
          </div>
        </div>
      )}
      {enabled && !required && (
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Input label={t("settings.currentPassword")} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.password?.map((k) => t(k))} />
          <SubmitButton busy={busy} className="btn-secondary text-red-dark" onClick={() => run(() => api("/api/me/2fa/disable", { body: { password: pw } }), () => setPw(""))}><ShieldOff size={16} />{t("settings.disable2fa")}</SubmitButton>
        </div>
      )}
      {enabled && required && <p className="text-xs text-ink-muted">{t("auth.mfaPolicy")}</p>}
    </div>
  );
}

export function ClinicSwitcher({ clinics, current }: { clinics: { id: string; name: string }[]; current: string }) {
  const { t } = useT();
  const { busy, run } = useSaver();
  const [id, setId] = useState(current);
  return (
    <div className="card space-y-3">
      <h2 className="card-title">{t("settings.switchClinic")}</h2>
      <Select label={t("settings.clinics")} value={id} onChange={(e) => setId(e.target.value)}>{clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      <div className="flex justify-end"><SubmitButton busy={busy} disabled={id === current} onClick={() => run(() => api("/api/clinics/switch", { body: { clinicId: id } }), () => { window.location.href = "/dashboard"; })}>{t("settings.switchClinic")}</SubmitButton></div>
    </div>
  );
}
