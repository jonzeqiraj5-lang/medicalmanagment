"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

export function SettingsNav({ items, title }: { items: { href: string; label: string }[]; title: string }) {
  const path = usePathname();
  return (
    <aside className="no-print">
      <div className="card p-2 lg:sticky lg:top-4">
        <div className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</div>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={clsx("whitespace-nowrap rounded-input px-3 py-2 text-sm", path.startsWith(i.href) ? "bg-primary-tint font-semibold text-primary" : "text-ink-2 hover:bg-page hover:text-primary")}>{i.label}</Link>
          ))}
        </nav>
      </div>
    </aside>
  );
}
