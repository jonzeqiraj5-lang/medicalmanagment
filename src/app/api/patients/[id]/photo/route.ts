import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { readUpload, saveEncrypted, loadDecrypted, removeFile, sniff } from "@/lib/storage";
import { audit } from "@/lib/audit";

type P = { id: string };

export const GET = route<P>(["patients.read"], async (_req, ctx, { id }) => {
  const p = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId }, select: { photoPath: true } });
  if (!p?.photoPath) notFound();
  const buf = await loadDecrypted(p.photoPath);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": sniff(buf, true).mime, "Cache-Control": "private, max-age=300" } });
});

export const POST = route<P>(["patients.write"], async (req, ctx, { id }) => {
  const p = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId }, select: { photoPath: true } });
  if (!p) notFound();
  const form = await req.formData();
  const { buf } = await readUpload(form.get("file") as File | null, true);
  const stored = await saveEncrypted(ctx.clinicId, buf);
  if (p.photoPath) await removeFile(p.photoPath);
  await prisma.patient.update({ where: { id }, data: { photoPath: stored.key } });
  await audit(ctx, { action: "UPLOAD", entity: "PatientPhoto", entityId: id, patientId: id });
  return { ok: true };
});
