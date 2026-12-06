import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, errorResponse, body } from "@/lib/api";
import { verifyPassword, hashPassword } from "@/lib/auth/password";
import { createSession, clientIp } from "@/lib/auth/session";
import { isRateLimited, recordAttempt, failuresSince, MAX_PER_USER, LOCK_MINUTES } from "@/lib/auth/rateLimit";
import { audit } from "@/lib/audit";
import { PENDING_ROLE_KEY } from "@/lib/users";

const schema = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) });
// A constant dummy hash keeps response timing similar for unknown usernames.
let dummy: Promise<string> | null = null;
const dummyHash = () => (dummy ??= hashPassword("timing-equaliser-not-a-password-1"));

export async function POST(req: NextRequest) {
  try {
    await assertCsrf(req);
    const { username, password } = await body(req, schema);
    const ip = await clientIp();
    const uname = username.toLowerCase();

    if (await isRateLimited(ip, uname)) {
      return NextResponse.json({ error: "auth.locked" }, { status: 429 });
    }
    const user = await prisma.user.findUnique({ where: { username: uname }, include: { role: { select: { key: true } } } });
    const ok = await verifyPassword(user?.passwordHash ?? (await dummyHash()), password);

    if (!user || !ok || (user.lockedUntil && user.lockedUntil > new Date())) {
      await recordAttempt([`ip:${ip}`, `user:${uname}`], false);
      if (user) {
        const fails = await failuresSince(`user:${uname}`);
        if (fails >= MAX_PER_USER) await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
        await audit({ clinicId: user.clinicId ?? "", userId: user.id, ip }, { action: "LOGIN_FAILED", entity: "User", entityId: user.id });
      }
      return NextResponse.json({ error: user?.lockedUntil && user.lockedUntil > new Date() ? "auth.locked" : "auth.invalid" }, { status: 401 });
    }
    if (!user.isActive) return NextResponse.json({ error: user.role.key === PENDING_ROLE_KEY ? "auth.pending" : "auth.deactivated" }, { status: 403 });

    await recordAttempt([`ip:${ip}`, `user:${uname}`], true);
    const clinicId = user.clinicId ?? (await prisma.clinic.findFirst({ orderBy: { createdAt: "asc" } }))?.id ?? null;
    const mfa = user.totpEnabled;
    await createSession(user.id, clinicId, mfa);
    if (!mfa) {
      await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null } });
      await audit({ clinicId: clinicId ?? "", userId: user.id, ip }, { action: "LOGIN", entity: "User", entityId: user.id });
    }
    const res = NextResponse.json({ ok: true, mfa });
    res.cookies.set("kj_lang", user.locale, { path: "/", sameSite: "lax" });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
