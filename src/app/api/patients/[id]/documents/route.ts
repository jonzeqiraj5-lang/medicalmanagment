import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { readUpload, saveEncrypted } from "@/lib/storage";
import { audit } from "@/lib/audit";

const KINDS = ["DOCUMENT", "PHOTO", "CONSENT", "LAB", "IMAGING"];

export const POST = route<{ id: string }>(["patients.write"], async (req, ctx, { id }) => {
  const patient = await prisma.patient.findFirst({ where: { id, clinicId: ctx.clinicId }, select: { id: true } });
  if (!patient) notFound();
  const form = await req.formData();
  const kind = String(form.get("kind") ?? "DOCUMENT");
  if (!KINDS.includes(kind)) throw new HttpError(400, "validation");
  const { buf, type, safeName } = await readUpload(form.get("file") as File | null, kind === "PHOTO");
  const title = String(form.get("title") ?? "").trim().slice(0, 150) || safeName;
  const stored = await saveEncrypted(ctx.clinicId, buf);
  const doc = await prisma.patientDocument.create({
    data: { patientId: id, kind, title, fileName: safeName, mimeType: type.mime, sizeBytes: buf.length, storageKey: stored.key, sha256: stored.sha256, uploadedById: ctx.userId },
  });
  await audit(ctx, { action: "UPLOAD", entity: "PatientDocument", entityId: doc.id, patientId: id, details: { kind, size: buf.length } });
  return { id: doc.id };
});
