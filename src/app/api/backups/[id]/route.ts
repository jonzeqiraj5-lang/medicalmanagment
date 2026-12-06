import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { backupDir } from "@/lib/backup";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

/** Downloads the encrypted backup file (useless without APP_ENCRYPTION_KEY). */
export const GET = route<{ id: string }>(["backup.manage"], async (_req, ctx, { id }) => {
  if (!ctx.isSuperAdmin) throw new HttpError(403, "settings.superOnly");
  const rec = (await prisma.backupRecord.findUnique({ where: { id } })) ?? notFound();
  const full = path.resolve(backupDir(), rec.fileName);
  if (!full.startsWith(backupDir()) || !/^[\w.-]+$/.test(rec.fileName)) notFound();
  const buf = await fs.readFile(full).catch(() => notFound());
  await audit(ctx, { action: "EXPORT", entity: "BackupRecord", entityId: id });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${rec.fileName}"`, "Cache-Control": "no-store" } });
});
