import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** Liveness/readiness probe for containers. Exposes no data. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "db_unavailable" }, { status: 503 });
  }
}
