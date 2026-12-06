import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authenticator } from "otplib";
import { prisma } from "@/lib/db";
import { assertCsrf, errorResponse, body } from "@/lib/api";
import { loadSession, clientIp } from "@/lib/auth/session";
import { decryptText } from "@/lib/crypto";
import { recordAttempt, failuresSince, consumeTotp } from "@/lib/auth/rateLimit";
import { audit } from "@/lib/audit";

authenticator.options = { window: 1 };
const schema = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function POST(req: NextRequest) {
  try {
    await assertCsrf(req);
    const { code } = await body(req, schema);
    const s = await loadSession();
    if (!s || !s.session.mfaPending) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const key = `mfa:${s.user.id}`;
    if ((await failuresSince(key)) >= 5) return NextResponse.json({ error: "auth.locked" }, { status: 429 });

    const secret = decryptText(s.user.totpSecretEnc);
    if (!secret || !authenticator.verify({ token: code, secret }) || !(await consumeTotp(s.user.id, code))) {
      await recordAttempt([key], false);
      return NextResponse.json({ error: "auth.invalidCode" }, { status: 401 });
    }
    await recordAttempt([key], true);
    await prisma.session.update({ where: { id: s.session.id }, data: { mfaPending: false } });
    await prisma.user.update({ where: { id: s.user.id }, data: { lastLoginAt: new Date() } });
    await audit({ clinicId: s.clinic?.id ?? "", userId: s.user.id, ip: await clientIp() }, { action: "LOGIN", entity: "User", entityId: s.user.id, details: { mfa: true } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
