import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { patientSchema } from "@/lib/validators";
import { encryptText, blindIndex, decryptText } from "@/lib/crypto";
import { audit, revision } from "@/lib/audit";
import { z } from "zod";

type P = { id: string };

async function load(clinicId: string, id: string) {
  const p = await prisma.patient.findFirst({ where: { id, clinicId } });
  if (!p) notFound();
  return p;
}

export const GET = route<P>(["patients.read"], async (_req, ctx, { id }) => {
  const p = await load(ctx.clinicId, id);
  await audit(ctx, { action: "READ", entity: "Patient", entityId: id, patientId: id, details: { via: "api" } });
  const { personalNumberEnc, personalNumberHash: _h, ...rest } = p;
  return { ...rest, personalNumber: decryptText(personalNumberEnc) };
});

export const PUT = route<P>(["patients.write"], async (req, ctx, { id }) => {
  const before = await load(ctx.clinicId, id);
  if (before.anonymizedAt) throw new HttpError(409, "anonymized");
  const { personalNumber, ...rest } = await body(req, patientSchema);
  const hash = personalNumber ? blindIndex(personalNumber) : null;
  if (hash && hash !== before.personalNumberHash) {
    const dup = await prisma.patient.findFirst({ where: { clinicId: ctx.clinicId, personalNumberHash: hash, NOT: { id } }, select: { id: true } });
    if (dup) throw new HttpError(409, "patients.duplicateWarning", { id: dup.id });
  }
  const after = await prisma.patient.update({
    where: { id },
    data: { ...rest, personalNumberEnc: personalNumber ? encryptText(personalNumber) : null, personalNumberHash: hash },
  });
  const strip = (x: typeof before) => ({ ...x, personalNumberEnc: x.personalNumberEnc ? "[encrypted]" : null, personalNumberHash: undefined });
  await revision(ctx, "Patient", id, strip(before), strip(after), id);
  await audit(ctx, { action: "UPDATE", entity: "Patient", entityId: id, patientId: id });
  return { ok: true };
});

/** Soft delete (deactivation). Medical records are retained per the clinic retention policy. */
export const DELETE = route<P>(["patients.delete"], async (_req, ctx, { id }) => {
  await load(ctx.clinicId, id);
  await prisma.patient.update({ where: { id }, data: { isActive: false } });
  await audit(ctx, { action: "DEACTIVATE", entity: "Patient", entityId: id, patientId: id });
  return { ok: true };
});

export const PATCH = route<P>(["patients.write"], async (req, ctx, { id }) => {
  const { isActive } = await body(req, z.object({ isActive: z.boolean() }));
  await load(ctx.clinicId, id);
  await prisma.patient.update({ where: { id }, data: { isActive } });
  await audit(ctx, { action: isActive ? "ACTIVATE" : "DEACTIVATE", entity: "Patient", entityId: id, patientId: id });
  return { ok: true };
});
