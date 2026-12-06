"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  LayoutDashboard, ClipboardList, FilePlus2, Stethoscope, Users, FileText, Calculator, CalendarPlus, FlaskConical, Pill,
  LineChart, Settings, ChevronDown, Menu, X, LogOut, UserCircle, Globe,
} from "lucide-react";
import { Logo } from "./Logo";
import { useT } from "./providers";
import { api } from "@/lib/client";

export type ShellUser = { name: string; subtitle: string; initials: string; permissions: string[]; clinicName: string };

type Item = { href: string; key: string; icon: typeof Users; perm?: string; match?: RegExp };

// Verified top navigation order: Vizitat · Shto Vizitë · Pacientët · Përdoruesit · Faturimi · Arka · Terminet | Raportet · Cilësimet.
// Paneli, Laboratori and Recetat are additions for modules of this application.
const LEFT: Item[] = [
  { href: "/dashboard", key: "nav.dashboard", icon: LayoutDashboard, perm: "dashboard.view" },
  { href: "/examinations", key: "nav.visits", icon: ClipboardList, perm: "exams.read", match: /^\/examinations(?!\/new)/ },
  { href: "/examinations/new", key: "nav.addVisit", icon: FilePlus2, perm: "exams.write" },
  { href: "/patients", key: "nav.patients", icon: Stethoscope, perm: "patients.read" },
  { href: "/settings/users", key: "nav.users", icon: Users, perm: "admin.users" },
  { href: "/finance/invoices", key: "nav.invoicing", icon: FileText, perm: "finance.read" },
  { href: "/finance/cash", key: "nav.cash", icon: Calculator, perm: "finance.cash" },
  { href: "/appointments", key: "nav.appointments", icon: CalendarPlus, perm: "appointments.read" },
  { href: "/laboratory", key: "nav.laboratory", icon: FlaskConical, perm: "lab.read" },
  { href: "/prescriptions", key: "nav.prescriptions", icon: Pill, perm: "prescriptions.read" },
];
const RIGHT: Item[] = [
  { href: "/reports", key: "nav.reports", icon: LineChart, perm: "reports.view" },
  { href: "/settings", key: "nav.settings", icon: Settings, match: /^\/settings(?!\/users)/ },
];

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const { t, locale } = useT();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => userRef.current && !userRef.current.contains(e.target as Node) && setUserOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const can = (p?: string) => !p || user.permissions.includes(p);
  const isActive = (it: Item) => (it.match ? it.match.test(pathname) : pathname === it.href || pathname.startsWith(it.href + "/"));

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }
  async function switchLang(l: "sq" | "en") {
    await api("/api/locale", { body: { locale: l } });
    window.location.reload();
  }

  const link = (it: Item) => (
    <Link
      key={it.href}
      href={it.href}
      className={clsx(
        "flex items-center gap-1.5 whitespace-nowrap px-[14px] py-3 text-[15px] font-medium transition-colors 2xl:text-[16px]",
        isActive(it) ? "text-primary-link" : "text-nav hover:text-ink-strong",
      )}
    >
      <it.icon size={18} strokeWidth={2.2} />
      {t(it.key)}
    </Link>
  );

  return (
    <div className="min-h-screen bg-page">
      {/* Header — verified teal bar with logo left, user right */}
      <header className="no-print bg-primary text-white">
        <div className="mx-auto flex h-header max-w-container items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <button className="nav:hidden" onClick={() => setMenuOpen((v) => !v)} aria-label={t("nav.menu")}>{menuOpen ? <X /> : <Menu />}</button>
            <Link href="/dashboard" aria-label="Kujdesi"><Logo light /></Link>
          </div>
          <div className="relative" ref={userRef}>
            <button className="flex items-center gap-3 text-left" onClick={() => setUserOpen((v) => !v)} aria-haspopup="menu" aria-expanded={userOpen}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-primary-hover text-sm font-semibold">{user.initials}</span>
              <span className="hidden sm:block">
                <span className="block text-[15px] font-medium leading-tight">{user.name}</span>
                <span className="block text-xs leading-tight opacity-90">{user.subtitle}</span>
              </span>
              <ChevronDown size={18} />
            </button>
            {userOpen && (
              <div role="menu" className="absolute right-0 top-12 z-40 w-60 rounded-tile bg-white py-2 text-sm text-ink shadow-dropdown">
                <div className="border-b border-divider px-4 pb-2 text-xs text-ink-muted">{user.clinicName}</div>
                <Link href="/profile" className="flex items-center gap-2 px-4 py-2 hover:bg-primary-tint hover:text-primary" onClick={() => setUserOpen(false)}><UserCircle size={16} />{t("nav.profile")}</Link>
                <div className="flex items-center gap-2 px-4 py-2"><Globe size={16} />{t("nav.language")}:
                  {(["sq", "en"] as const).map((l) => (
                    <button key={l} onClick={() => switchLang(l)} className={clsx("rounded-input px-2 py-0.5 text-xs", locale === l ? "bg-primary-select text-primary" : "hover:bg-primary-hover-bg")}>{l === "sq" ? "Shqip" : "English"}</button>
                  ))}
                </div>
                <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-2 text-left text-red-dark hover:bg-red-bg"><LogOut size={16} />{t("nav.logout")}</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Navigation — verified white bar with icon + label items; collapses below 770px */}
      <nav className="no-print border-b border-divider bg-white">
        <div className="mx-auto hidden max-w-container items-center justify-between px-2 nav:flex">
          <div className="flex min-w-0 items-center overflow-x-auto">{LEFT.filter((i) => can(i.perm)).map(link)}</div>
          <div className="flex items-center">{RIGHT.filter((i) => can(i.perm)).map(link)}</div>
        </div>
        {menuOpen && <div className="flex flex-col py-2 shadow-list nav:hidden">{[...LEFT, ...RIGHT].filter((i) => can(i.perm)).map(link)}</div>}
      </nav>

      <main className="mx-auto max-w-container px-4 py-6">{children}</main>
    </div>
  );
}
