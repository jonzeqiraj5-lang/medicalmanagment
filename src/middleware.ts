import { NextResponse, type NextRequest } from "next/server";

// Edge middleware: (1) issues the double-submit CSRF cookie, (2) sends visitors without a session
// cookie to /login. Real session validation and authorization happen server-side per request.
const PUBLIC = ["/login", "/register", "/api/auth/register", "/api/auth/login", "/api/auth/2fa", "/api/locale", "/api/health", "/_next", "/favicon", "/brand"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic = PUBLIC.some((p) => pathname.startsWith(p));
  const hasSession = req.cookies.has("kj_session");

  let res: NextResponse;
  if (!isPublic && !hasSession) {
    if (pathname.startsWith("/api/")) res = NextResponse.json({ error: "unauthorized" }, { status: 401 });
    else res = NextResponse.redirect(new URL("/login", req.url));
  } else {
    res = NextResponse.next();
  }
  if (!req.cookies.has("kj_csrf")) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
    res.cookies.set("kj_csrf", token, { sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/" });
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
