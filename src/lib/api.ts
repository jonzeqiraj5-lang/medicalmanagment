import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { ZodError, type ZodTypeAny, type output } from "zod";
import { Prisma } from "@prisma/client";
import { HttpError, requireApi, type Ctx } from "@/lib/auth/context";
import type { Permission } from "@/lib/auth/permissions";
import { CSRF_COOKIE } from "@/lib/auth/session";
import { safeEqual } from "@/lib/crypto";

type RouteCtx<P> = { params: Promise<P> };
type Handler<P> = (req: NextRequest, ctx: Ctx, params: P) => Promise<Response | unknown>;

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** CSRF defence: same-origin check + double-submit token (cookie must equal X-CSRF-Token header). */
export async function assertCsrf(req: NextRequest) {
  if (!MUTATING.has(req.method)) return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) throw new HttpError(403, "csrf");
  const cookie = (await cookies()).get(CSRF_COOKIE)?.value;
  const header = req.headers.get("x-csrf-token");
  if (!cookie || !header || !safeEqual(cookie, header)) throw new HttpError(403, "csrf");
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.code, details: e.details, ...(e.code === "validation" && e.details ? { fields: e.details } : {}) }, { status: e.status });
  if (e instanceof ZodError) {
    return NextResponse.json({ error: "validation", fields: e.flatten().fieldErrors }, { status: 400 });
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return NextResponse.json({ error: "duplicate" }, { status: 409 });
    if (e.code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  console.error(e);
  return NextResponse.json({ error: "server_error" }, { status: 500 });
}

/** Wraps an authenticated route handler: CSRF, authentication, permissions, error mapping. */
export function route<P = Record<string, string>>(perms: Permission[], handler: Handler<P>) {
  return async (req: NextRequest, rc: RouteCtx<P>) => {
    try {
      await assertCsrf(req);
      const ctx = await requireApi(...perms);
      // Clinic policy "require 2FA": until the user enrolls, only their own profile endpoints work.
      if (ctx.clinic.require2fa && !ctx.user.totpEnabled && !req.nextUrl.pathname.startsWith("/api/me/")) throw new HttpError(403, "auth.mfaRequired");
      const params = (await rc?.params) ?? ({} as P);
      const out = await handler(req, ctx, params);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function body<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<output<S>> {
  let data: unknown;
  try {
    data = await req.json();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  return schema.parse(data);
}

export function notFound(): never {
  throw new HttpError(404, "not_found");
}

export function qp(req: NextRequest, key: string): string | undefined {
  return req.nextUrl.searchParams.get(key) ?? undefined;
}
