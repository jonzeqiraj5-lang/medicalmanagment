// Dev helper: renders one sample of every document type into a folder (for visual QA).
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { DOCUMENTS } from "../src/lib/documents";
import type { Ctx } from "../src/lib/auth/context";
import { buildExport, EXPORTS } from "../src/lib/exportKinds";
import { toPdf, toXlsx } from "../src/lib/exporters";

async function main() {
  const out = process.argv[2] ?? "./storage/samples";
  fs.mkdirSync(out, { recursive: true });
  const clinic = await prisma.clinic.findFirstOrThrow();
  const admin = await prisma.user.findFirstOrThrow({ where: { clinicId: clinic.id, username: "admin" }, include: { role: true, departments: true } });
  const ctx = { userId: admin.id, clinicId: clinic.id, clinic, user: admin, permissions: new Set(), isSuperAdmin: false, can: () => true, ip: "cli", locale: "sq" } as unknown as Ctx;
  const ids: Record<string, string | undefined> = {
    exam: (await prisma.examination.findFirst({ where: { clinicId: clinic.id, status: "FINALIZED", diagnoses: { some: {} } }, orderBy: { examinedAt: "desc" } }))?.id,
    prescription: (await prisma.prescription.findFirst({ where: { clinicId: clinic.id }, orderBy: { createdAt: "desc" } }))?.id,
    lab: (await prisma.labOrder.findFirst({ where: { clinicId: clinic.id, status: "VERIFIED" }, orderBy: { createdAt: "desc" } }))?.id,
    history: (await prisma.patient.findFirst({ where: { clinicId: clinic.id, examinations: { some: {} } } }))?.id,
    invoice: (await prisma.invoice.findFirst({ where: { clinicId: clinic.id, payments: { some: {} } }, orderBy: { issueDate: "desc" } }))?.id,
    receipt: (await prisma.payment.findFirst({ where: { clinicId: clinic.id } }))?.id,
    certificate: (await prisma.medicalCertificate.findFirst({ where: { clinicId: clinic.id } }))?.id,
    referral: (await prisma.referral.findFirst({ where: { clinicId: clinic.id } }))?.id,
  };
  for (const [type, id] of Object.entries(ids)) {
    if (!id) { console.log(`${type}: no sample`); continue; }
    const r = await DOCUMENTS[type].build(ctx, id);
    fs.writeFileSync(path.join(out, `${type}.pdf`), r.buf);
    console.log(`${type}: ${r.buf.length} bytes`);
  }
  const now = new Date();
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  for (const kind of Object.keys(EXPORTS)) {
    const spec = await buildExport(kind, ctx, { from });
    fs.writeFileSync(path.join(out, `export-${kind}.pdf`), await toPdf(clinic.id, "sq", spec, EXPORTS[kind].docType));
    fs.writeFileSync(path.join(out, `export-${kind}.xlsx`), await toXlsx(spec));
    console.log(`export ${kind}: ok`);
  }
}
main().finally(() => prisma.$disconnect());
