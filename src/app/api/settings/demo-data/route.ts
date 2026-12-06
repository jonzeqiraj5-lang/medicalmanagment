import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { createBackup } from "@/lib/backup";
import { isDemoUser, purgeDemoData } from "@/lib/demoData";
import { removeFile } from "@/lib/storage";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// Permanently removes the fictional demo data. An encrypted backup is always written first.
export const POST = route(["admin.settings", "admin.users"], async (req, ctx) => {
  await body(req, z.object({ confirm: z.literal("DELETE-DEMO") }));
  const me = await prisma.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { username: true, email: true } });
  if (isDemoUser(me)) throw new HttpError(409, "settings.demoOwnAccount");
  const b = await createBackup(prisma);
  await prisma.backupRecord.create({ data: { clinicId: ctx.clinicId, fileName: b.fileName, sizeBytes: b.sizeBytes, sha256: b.sha256, createdById: ctx.userId } });
  const { files, ...result } = await prisma.$transaction((tx) => purgeDemoData(tx, ctx.clinicId), { timeout: 120_000, maxWait: 15_000 });
  await Promise.allSettled(files.map((f) => removeFile(f)));
  await audit(ctx, { action: "DELETE", entity: "DemoData", details: { ...result, backup: b.fileName } });
  return { ok: true, ...result };
});
