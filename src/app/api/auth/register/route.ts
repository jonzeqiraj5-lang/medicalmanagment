import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, errorResponse, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { hashPassword, passwordPolicyError } from "@/lib/auth/password";
import { clientIp } from "@/lib/auth/session";
import { recordAttempt, failuresSince } from "@/lib/auth/rateLimit";
import { audit } from "@/lib/audit";
import { PENDING_ROLE_KEY } from "@/lib/users";

// Self-service account request. The account is created INACTIVE with the "awaiting approval" role
// (no permissions). It cannot sign in until a clinic administrator activates it and assigns a role
// in Settings → Users. No patient data is reachable through this endpoint.
const MAX_REQUESTS_PER_IP = 5; // per 15-minute window

const schema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "auth.usernameRule"),
  email: z.string().trim().toLowerCase().email().max(120).optional().or(z.literal("").transform(() => undefined)),
  phone: z.string().trim().max(40).optional(),
  password: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  try {
    await assertCsrf(req);
    const ip = await clientIp();
    if ((await failuresSince(`register:${ip}`)) >= MAX_REQUESTS_PER_IP) {
      return NextResponse.json({ error: "auth.tooManyRequests" }, { status: 429 });
    }
    const input = await body(req, schema);
    const pwErr = passwordPolicyError(input.password);
    if (pwErr) throw new HttpError(400, "validation", { password: [pwErr] });

    const clinic = await prisma.clinic.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!clinic) throw new HttpError(409, "auth.noClinic");

    const taken = await prisma.user.findFirst({
      where: { OR: [{ username: input.username }, ...(input.email ? [{ email: input.email }] : [])] },
      select: { username: true },
    });
    if (taken) throw new HttpError(409, "validation", taken.username === input.username ? { username: ["auth.usernameTaken"] } : { email: ["auth.emailTaken"] });

    const role = await prisma.role.upsert({
      where: { clinicId_key: { clinicId: clinic.id, key: PENDING_ROLE_KEY } },
      update: {},
      create: { clinicId: clinic.id, key: PENDING_ROLE_KEY, nameSq: "Në pritje të miratimit", nameEn: "Awaiting approval", permissions: [], isSystem: true },
    });
    const user = await prisma.user.create({
      data: {
        clinicId: clinic.id, roleId: role.id, username: input.username, email: input.email ?? null,
        firstName: input.firstName, lastName: input.lastName, phone: input.phone || null,
        passwordHash: await hashPassword(input.password), isActive: false,
        locale: req.cookies.get("kj_lang")?.value === "en" ? "en" : "sq",
      },
    });
    await recordAttempt([`register:${ip}`], false); // counts toward the per-IP request budget
    await audit({ clinicId: clinic.id, userId: user.id, ip }, { action: "CREATE", entity: "User", entityId: user.id, details: { username: user.username, selfRegistered: true } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
