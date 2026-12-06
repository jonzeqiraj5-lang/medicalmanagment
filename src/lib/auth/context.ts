import { redirect } from "next/navigation";
import type { Clinic } from "@prisma/client";
import { loadSession, clientIp } from "./session";
import { isPermission, type Permission } from "./permissions";

export type Ctx = {
  userId: string;
  clinicId: string;
  clinic: Clinic;
  user: NonNullable<Awaited<ReturnType<typeof loadSession>>>["user"];
  permissions: Set<Permission>;
  isSuperAdmin: boolean;
  can: (p: Permission) => boolean;
  ip: string;
  locale: "sq" | "en";
};

export class HttpError extends Error {
  constructor(public status: number, public code: string, public details?: unknown) {
    super(code);
  }
}

/** Resolves the authenticated context, or null. A pending second factor counts as unauthenticated. */
export async function getCtx(): Promise<Ctx | null> {
  const s = await loadSession();
  if (!s || s.session.mfaPending || !s.clinic) return null;
  const perms = new Set<Permission>(s.user.role.permissions.filter(isPermission));
  return {
    userId: s.user.id,
    clinicId: s.clinic.id,
    clinic: s.clinic,
    user: s.user,
    permissions: perms,
    isSuperAdmin: s.user.isSuperAdmin,
    can: (p) => perms.has(p),
    ip: await clientIp(),
    locale: s.user.locale === "en" ? "en" : "sq",
  };
}

/** For API handlers: throws 401/403 instead of redirecting. */
export async function requireApi(...perms: Permission[]): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new HttpError(401, "unauthorized");
  for (const p of perms) if (!ctx.can(p)) throw new HttpError(403, "forbidden");
  return ctx;
}

/** For server-rendered pages: redirects to login, or to the forbidden page. */
export async function requirePage(...perms: Permission[]): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  if (ctx.clinic.require2fa && !ctx.user.totpEnabled) redirect("/profile?mfa=required");
  for (const p of perms) if (!ctx.can(p)) redirect("/forbidden");
  return ctx;
}
