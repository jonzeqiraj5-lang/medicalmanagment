import { NextResponse, type NextRequest } from "next/server";
import { assertCsrf, errorResponse } from "@/lib/api";
import { destroySession } from "@/lib/auth/session";
import { getCtx } from "@/lib/auth/context";
import { audit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    await assertCsrf(req);
    const ctx = await getCtx();
    if (ctx) await audit(ctx, { action: "LOGOUT", entity: "User", entityId: ctx.userId });
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
