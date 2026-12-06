import { prisma } from "@/lib/db";
import { route } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { createBackup } from "@/lib/backup";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// Whole-database backups contain every clinic's data, so they are limited to the super administrator.
export const POST = route(["backup.manage"], async (_req, ctx) => {
  if (!ctx.isSuperAdmin) throw new HttpError(403, "settings.superOnly");
  const r = await createBackup(prisma);
  const rec = await prisma.backupRecord.create({ data: { clinicId: ctx.clinicId, fileName: r.fileName, sizeBytes: r.sizeBytes, sha256: r.sha256, createdById: ctx.userId } });
  await audit(ctx, { action: "BACKUP", entity: "BackupRecord", entityId: rec.id, details: { fileName: r.fileName, sizeBytes: r.sizeBytes } });
  return { id: rec.id, fileName: r.fileName };
});
