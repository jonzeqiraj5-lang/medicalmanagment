import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";

export const SESSION_COOKIE = "kj_session";
export const CSRF_COOKIE = "kj_csrf";
const ABSOLUTE_HOURS = 12;

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "127.0.0.1").trim();
}

export async function createSession(userId: string, clinicId: string | null, mfaPending: boolean) {
  const token = randomToken(32);
  const h = await headers();
  await prisma.session.create({
    data: {
      id: sha256(token),
      userId,
      clinicId,
      mfaPending,
      expiresAt: new Date(Date.now() + ABSOLUTE_HOURS * 3600_000),
      ip: await clientIp(),
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ABSOLUTE_HOURS * 3600,
  });
  return token;
}

export async function readSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function destroySession() {
  const token = await readSessionToken();
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  (await cookies()).delete(SESSION_COOKIE);
}

/** Loads a valid (non-expired, non-idle) session with user, role and clinic. */
export async function loadSession() {
  const token = await readSessionToken();
  if (!token) return null;
  const s = await prisma.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { include: { role: true, clinic: true, departments: true } } },
  });
  if (!s) return null;
  const now = Date.now();
  const clinicId = s.clinicId ?? s.user.clinicId;
  const clinic = clinicId ? await prisma.clinic.findUnique({ where: { id: clinicId } }) : null;
  const idleMin = clinic?.sessionTimeoutMin ?? 30;
  if (s.expiresAt.getTime() < now || now - s.lastSeenAt.getTime() > idleMin * 60_000 || !s.user.isActive) {
    await prisma.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  if (now - s.lastSeenAt.getTime() > 30_000) {
    await prisma.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  return { session: s, user: s.user, clinic };
}
