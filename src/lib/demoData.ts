import type { Prisma, PrismaClient } from "@prisma/client";

// Finds and removes the fictional data created by prisma/seed.ts. The rules are deliberately strict so
// that real records are never matched:
//  - patients: the seed back-dates them (5+ days), so they are older than the clinic itself. A patient
//    registered in the app can never be older than the clinic.
//  - staff: seeded username AND seeded e-mail domain.
//  - expenses / cash registers: created by seeded staff while the seed ran (before the app could be used).
// Catalogs (departments, services, lab tests, medications, ICD-10, templates, roles) are kept.
// The super administrator is kept, because backups depend on it.

type Db = PrismaClient | Prisma.TransactionClient;
const STAFF = ["admin", "dr.gashi", "dr.rama", "dr.ukaj", "dr.shala", "dr.krasniqi", "dr.osmani", "dr.berisha", "infermierja", "recepsioni", "laboranti", "kontabiliteti"];
const DEMO_DOMAIN = "@shendeti-demo.test";
const SEED_WINDOW_MS = 5 * 60_000;

/** Seeded clinic details; a field is cleared only while it still holds the seeded value. */
const CLINIC = {
  name: "Poliklinika Demo “Shëndeti”", legalName: "Shëndeti Demo SH.P.K.", businessNumber: "810000000", fiscalNumber: "600000000", address: "Rr. Nënë Tereza 1", city: "Prishtinë",
  phone: "+383 38 000 000", email: "info@shendeti-demo.test", website: "shendeti-demo.test", bankName: "Banka Demo", bankAccount: "1000000000000000",
} as const;
export const PLACEHOLDER_NAME = "Klinika ime";

export const isDemoUser = (u: { username: string; email: string | null }) =>
  u.username === "superadmin" || (STAFF.includes(u.username) && !!u.email?.endsWith(DEMO_DOMAIN));

async function scope(db: Db, clinicId: string) {
  const clinic = await db.clinic.findUniqueOrThrow({ where: { id: clinicId } });
  const staff = await db.user.findMany({ where: { clinicId, isSuperAdmin: false, username: { in: STAFF }, email: { endsWith: DEMO_DOMAIN } }, select: { id: true } });
  const staffIds = staff.map((u) => u.id);
  const patient: Prisma.PatientWhereInput = { clinicId, createdAt: { lt: clinic.createdAt } };
  const expense: Prisma.ExpenseWhereInput = { clinicId, createdById: { in: staffIds }, createdAt: { lt: new Date(clinic.createdAt.getTime() + SEED_WINDOW_MS) } };
  const cash: Prisma.CashSessionWhereInput = { clinicId, openedById: { in: staffIds }, date: { lte: new Date(clinic.createdAt.getTime() + 2 * 3600_000) } };
  return { clinic, staffIds, patient, expense, cash };
}

export async function demoSummary(db: Db, clinicId: string) {
  const s = await scope(db, clinicId);
  const ofPatient = { clinicId, patient: s.patient };
  const [patients, appointments, examinations, prescriptions, labOrders, invoices, expenses, realPatients] = await Promise.all([
    db.patient.count({ where: s.patient }), db.appointment.count({ where: ofPatient }), db.examination.count({ where: ofPatient }), db.prescription.count({ where: ofPatient }),
    db.labOrder.count({ where: ofPatient }), db.invoice.count({ where: ofPatient }), db.expense.count({ where: s.expense }),
    db.patient.count({ where: { clinicId, createdAt: { gte: s.clinic.createdAt } } }),
  ]);
  return { patients, appointments, examinations, prescriptions, labOrders, invoices, expenses, staff: s.staffIds.length, realPatients, clinicDetails: s.clinic.name === CLINIC.name };
}

/** Deletes the demo data. Run inside a transaction. Returns stored files to remove afterwards. */
export async function purgeDemoData(tx: Prisma.TransactionClient, clinicId: string) {
  const s = await scope(tx, clinicId);
  const pts = await tx.patient.findMany({ where: s.patient, select: { id: true, photoPath: true, documents: { select: { storageKey: true } } } });
  const ids = pts.map((p) => p.id);
  const files = pts.flatMap((p) => [p.photoPath, ...p.documents.map((d) => d.storageKey)]).filter((f): f is string => !!f);

  const payWhere: Prisma.PaymentWhereInput = { clinicId, OR: [{ patientId: { in: ids } }, { invoice: { patientId: { in: ids } } }] };
  const payIds = (await tx.payment.findMany({ where: payWhere, select: { id: true } })).map((p) => p.id);
  const expIds = (await tx.expense.findMany({ where: s.expense, select: { id: true } })).map((e) => e.id);
  await tx.cashEntry.deleteMany({ where: { OR: [{ paymentId: { in: payIds } }, { expenseId: { in: expIds } }] } });
  await tx.payment.deleteMany({ where: { id: { in: payIds } } });
  await tx.expense.deleteMany({ where: { id: { in: expIds } } });
  await tx.invoice.deleteMany({ where: { clinicId, patientId: { in: ids } } });
  await tx.recordRevision.deleteMany({ where: { clinicId, patientId: { in: ids } } });
  await tx.patient.deleteMany({ where: { id: { in: ids } } }); // cascades to visits, prescriptions, lab, documents…
  // Registers that only held demo money; one with any real entry is kept.
  await tx.cashSession.deleteMany({ where: { ...s.cash, payments: { none: {} }, expenses: { none: {} }, entries: { none: { type: { not: "OPENING" } } } } });

  // Staff still referenced by real records are deactivated, so those records keep their author.
  const staff = await tx.user.findMany({
    where: { id: { in: s.staffIds } },
    select: { id: true, _count: { select: { appointments: true, createdAppts: true, examinations: true, finalizedExams: true, prescriptions: true, labOrders: true, labVerified: true, labCollected: true, labResults: true, invoices: true, invoiceItems: true, payments: true, expenses: true, certificates: true, referrals: true, documents: true, consents: true, waitingList: true, cashOpened: true, cashClosed: true } } },
  });
  const used = staff.filter((u) => Object.values(u._count).some((n) => n > 0)).map((u) => u.id);
  await tx.user.deleteMany({ where: { id: { in: s.staffIds, notIn: used } } });
  await tx.user.updateMany({ where: { id: { in: used } }, data: { isActive: false } });
  await tx.session.deleteMany({ where: { userId: { in: used } } });

  // Clinic details, locations and numbering.
  const c = s.clinic;
  const data: Prisma.ClinicUpdateInput = {};
  if (c.name === CLINIC.name) data.name = PLACEHOLDER_NAME;
  for (const k of ["legalName", "businessNumber", "fiscalNumber", "address", "city", "phone", "email", "website", "bankName", "bankAccount"] as const) if (c[k] === CLINIC[k]) data[k] = null;
  if (!(await tx.patient.count({ where: { clinicId } }))) data.patientNextNumber = 1;
  if (!(await tx.invoice.count({ where: { clinicId } }))) data.invoiceNextNumber = 1;
  if (!(await tx.labOrder.count({ where: { clinicId } }))) data.labNextNumber = 1;
  await tx.clinic.update({ where: { id: clinicId }, data });
  await tx.location.deleteMany({ where: { clinicId, name: "Dega — Fushë Kosovë", address: "Rr. Nëna Tereze 50", appointments: { none: {} } } });
  await tx.location.updateMany({ where: { clinicId, name: "Qendra — Prishtinë", address: CLINIC.address }, data: { name: "Qendra", address: null, city: null, phone: null } });

  return { files, patients: ids.length, staffDeleted: staff.length - used.length, staffDeactivated: used.length };
}
