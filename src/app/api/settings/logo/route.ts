import fs from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { route } from "@/lib/api";
import { readUpload } from "@/lib/storage";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
const dir = () => path.resolve(process.env.STORAGE_DIR || "./storage", "logos");

/** Clinic logo (PNG/JPEG only; used on printed documents). Not patient data, stored unencrypted. */
export const POST = route(["admin.settings"], async (req: NextRequest, ctx) => {
  const form = await req.formData();
  const { buf, type } = await readUpload(form.get("file") as File | null, true);
  if (type.mime === "image/webp") throw new (await import("@/lib/auth/context")).HttpError(415, "documents.fileType"); // PDF engine supports PNG/JPEG
  await fs.mkdir(dir(), { recursive: true });
  const rel = `logos/${ctx.clinicId}.${type.ext}`;
  await fs.writeFile(path.resolve(process.env.STORAGE_DIR || "./storage", rel), buf);
  await prisma.clinic.update({ where: { id: ctx.clinicId }, data: { logoPath: rel } });
  await audit(ctx, { action: "UPDATE", entity: "Clinic", entityId: ctx.clinicId, details: { logo: true } });
  return { ok: true };
});

export const DELETE = route(["admin.settings"], async (_req, ctx) => {
  await prisma.clinic.update({ where: { id: ctx.clinicId }, data: { logoPath: null } });
  await audit(ctx, { action: "UPDATE", entity: "Clinic", entityId: ctx.clinicId, details: { logo: false } });
  return { ok: true };
});

export const GET = route([], async (_req, ctx) => {
  const c = await prisma.clinic.findUnique({ where: { id: ctx.clinicId }, select: { logoPath: true } });
  if (!c?.logoPath) return new Response(null, { status: 404 });
  const root = path.resolve(process.env.STORAGE_DIR || "./storage");
  const full = path.resolve(root, c.logoPath);
  if (!full.startsWith(root)) return new Response(null, { status: 404 });
  const buf = await fs.readFile(full).catch(() => null);
  if (!buf) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": c.logoPath.endsWith(".png") ? "image/png" : "image/jpeg", "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" } });
});
