import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

/** Atomically allocates the next patient code (P-000001) for a clinic inside a transaction. */
export async function nextPatientCode(tx: Tx, clinicId: string) {
  const c = await tx.clinic.update({ where: { id: clinicId }, data: { patientNextNumber: { increment: 1 } }, select: { patientNextNumber: true } });
  return `P-${String(c.patientNextNumber - 1).padStart(6, "0")}`;
}

export async function nextInvoiceNumber(tx: Tx, clinicId: string) {
  const c = await tx.clinic.update({ where: { id: clinicId }, data: { invoiceNextNumber: { increment: 1 } }, select: { invoiceNextNumber: true, invoicePrefix: true } });
  const year = new Date().getFullYear();
  return `${c.invoicePrefix}-${year}-${String(c.invoiceNextNumber - 1).padStart(5, "0")}`;
}

export async function nextLabNumber(tx: Tx, clinicId: string) {
  const c = await tx.clinic.update({ where: { id: clinicId }, data: { labNextNumber: { increment: 1 } }, select: { labNextNumber: true } });
  const n = c.labNextNumber - 1;
  const ymd = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  return { number: `LAB-${String(n).padStart(6, "0")}`, sampleCode: `S${ymd}-${String(n).padStart(4, "0")}` };
}

/** Per-day sequence numbers for prescriptions, certificates and referrals (RX-20261206-001).
 *  Uses the clinic-local date and skips numbers already taken. */
export async function nextDocNumber(tx: Tx, clinicId: string, prefix: "RX" | "CERT" | "REF") {
  const now = new Date();
  const day = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const base = `${prefix}-${day}-`;
  const exists = async (number: string) =>
    prefix === "RX" ? !!(await tx.prescription.findFirst({ where: { clinicId, number }, select: { id: true } }))
      : prefix === "CERT" ? !!(await tx.medicalCertificate.findFirst({ where: { clinicId, number }, select: { id: true } }))
        : !!(await tx.referral.findFirst({ where: { clinicId, number }, select: { id: true } }));
  const where = { clinicId, number: { startsWith: base } };
  let n = (prefix === "RX" ? await tx.prescription.count({ where }) : prefix === "CERT" ? await tx.medicalCertificate.count({ where }) : await tx.referral.count({ where })) + 1;
  while (await exists(base + String(n).padStart(3, "0"))) n++;
  return base + String(n).padStart(3, "0");
}
