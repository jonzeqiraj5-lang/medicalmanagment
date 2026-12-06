import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { loadDecrypted, removeFile } from "@/lib/storage";
import { audit } from "@/lib/audit";

type P = { id: string };

async function find(clinicId: string, id: string) {
  const d = await prisma.patientDocument.findFirst({ where: { id, patient: { clinicId } } });
  if (!d) notFound();
  return d;
}

/** Streams a decrypted document to an authorized user; every access is audited. */
export const GET = route<P>(["patients.read"], async (req, ctx, { id }) => {
  const d = await find(ctx.clinicId, id);
  const buf = await loadDecrypted(d.storageKey);
  await audit(ctx, { action: "READ", entity: "PatientDocument", entityId: id, patientId: d.patientId });
  const inline = req.nextUrl.searchParams.get("inline") === "1";
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": d.mimeType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const DELETE = route<P>(["patients.write"], async (_req, ctx, { id }) => {
  const d = await find(ctx.clinicId, id);
  await removeFile(d.storageKey);
  await prisma.patientDocument.delete({ where: { id } });
  await audit(ctx, { action: "DELETE", entity: "PatientDocument", entityId: id, patientId: d.patientId, details: { fileName: d.fileName } });
  return { ok: true };
});
