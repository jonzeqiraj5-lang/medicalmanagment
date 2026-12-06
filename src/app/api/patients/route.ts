import { prisma } from "@/lib/db";
import { route, body, qp } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { patientSchema } from "@/lib/validators";
import { patientWhere } from "@/lib/queries";
import { encryptText, blindIndex } from "@/lib/crypto";
import { nextPatientCode } from "@/lib/numbering";
import { audit } from "@/lib/audit";

/** Patient picker / search (minimal fields only — never a bulk export of records). */
export const GET = route(["patients.read"], async (req, ctx) => {
  const q = qp(req, "q") ?? "";
  const rows = await prisma.patient.findMany({
    where: patientWhere(ctx.clinicId, { q }),
    select: { id: true, code: true, firstName: true, lastName: true, birthDate: true, phone: true, gender: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 15,
  });
  return { items: rows };
});

export const POST = route(["patients.write"], async (req, ctx) => {
  const data = await body(req, patientSchema);
  const { personalNumber, ...rest } = data;
  if (personalNumber) {
    const dup = await prisma.patient.findFirst({ where: { clinicId: ctx.clinicId, personalNumberHash: blindIndex(personalNumber) }, select: { id: true } });
    if (dup) throw new HttpError(409, "patients.duplicateWarning", { id: dup.id });
  }
  const patient = await prisma.$transaction(async (tx) => {
    const code = await nextPatientCode(tx, ctx.clinicId);
    return tx.patient.create({
      data: {
        ...rest,
        clinicId: ctx.clinicId,
        code,
        personalNumberEnc: personalNumber ? encryptText(personalNumber) : null,
        personalNumberHash: personalNumber ? blindIndex(personalNumber) : null,
      },
    });
  });
  await audit(ctx, { action: "CREATE", entity: "Patient", entityId: patient.id, patientId: patient.id });
  return { id: patient.id, code: patient.code };
});
