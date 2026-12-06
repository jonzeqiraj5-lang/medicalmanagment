import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, errorResponse, body } from "@/lib/api";
import { getCtx } from "@/lib/auth/context";

export async function POST(req: NextRequest) {
  try {
    await assertCsrf(req);
    const { locale } = await body(req, z.object({ locale: z.enum(["sq", "en"]) }));
    const ctx = await getCtx();
    if (ctx) await prisma.user.update({ where: { id: ctx.userId }, data: { locale } });
    const res = NextResponse.json({ ok: true });
    res.cookies.set("kj_lang", locale, { path: "/", sameSite: "lax", maxAge: 365 * 86400 });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
