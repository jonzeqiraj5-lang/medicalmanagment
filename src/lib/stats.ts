import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { startOfDay, endOfDay, startOfMonth, startOfYear, addDays, ymd } from "@/lib/dates";

const num = (v: unknown) => Number((v as Prisma.Decimal | null)?.toString() ?? 0);

/** Net collected revenue (payments − refunds) between two instants. */
export async function collected(clinicId: string, from: Date, to: Date) {
  const rows = await prisma.payment.groupBy({ by: ["type"], where: { clinicId, paidAt: { gte: from, lt: to } }, _sum: { amount: true } });
  const pay = rows.find((r) => r.type === "PAYMENT")?._sum.amount ?? new Prisma.Decimal(0);
  const ref = rows.find((r) => r.type === "REFUND")?._sum.amount ?? new Prisma.Decimal(0);
  return pay.minus(ref);
}

export async function outstanding(clinicId: string) {
  const r = await prisma.$queryRaw<{ v: Prisma.Decimal | null; n: bigint }[]>`
    SELECT COALESCE(SUM(total - "paidTotal" + "refundedTotal"), 0) AS v, COUNT(*) AS n FROM "Invoice"
    WHERE "clinicId" = ${clinicId} AND status IN ('ISSUED','PARTIALLY_PAID')`;
  return { amount: num(r[0]?.v), count: Number(r[0]?.n ?? 0) };
}

export async function dashboardStats(clinicId: string, from: Date, to: Date, doctorId?: string) {
  const now = new Date();
  const today0 = startOfDay(now), today1 = endOfDay(now);
  const docFilter = doctorId ? { doctorId } : {};

  const [patients, newPatients, todayAppts, upcomingList, upcomingCount, exams, daily, monthly, annual, inRange, owed] = await Promise.all([
    prisma.patient.count({ where: { clinicId, isActive: true } }),
    prisma.patient.count({ where: { clinicId, createdAt: { gte: from, lt: to } } }),
    prisma.appointment.count({ where: { clinicId, ...docFilter, startsAt: { gte: today0, lt: today1 }, status: { notIn: ["CANCELLED"] } } }),
    prisma.appointment.findMany({
      where: { clinicId, ...docFilter, startsAt: { gte: now }, status: { in: ["SCHEDULED", "CONFIRMED"] } },
      include: { patient: { select: { id: true, firstName: true, lastName: true } }, doctor: { select: { title: true, lastName: true } }, department: true },
      orderBy: { startsAt: "asc" }, take: 7,
    }),
    prisma.appointment.count({ where: { clinicId, ...docFilter, startsAt: { gte: now, lt: addDays(today0, 8) }, status: { in: ["SCHEDULED", "CONFIRMED"] } } }),
    prisma.examination.count({ where: { clinicId, ...docFilter, status: "FINALIZED", examinedAt: { gte: from, lt: to } } }),
    collected(clinicId, today0, today1),
    collected(clinicId, startOfMonth(now), today1),
    collected(clinicId, startOfYear(now), today1),
    collected(clinicId, from, to),
    outstanding(clinicId),
  ]);

  // Revenue per day in range (collected)
  const perDay = await prisma.$queryRaw<{ d: Date; v: Prisma.Decimal }[]>`
    SELECT date_trunc('day', ("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Belgrade') AS d,
           SUM(CASE WHEN type = 'REFUND' THEN -amount ELSE amount END) AS v
    FROM "Payment" WHERE "clinicId" = ${clinicId} AND "paidAt" >= ${from} AND "paidAt" < ${to}
    GROUP BY 1 ORDER BY 1`;
  const examsPerDay = await prisma.$queryRaw<{ d: Date; n: bigint }[]>`
    SELECT date_trunc('day', ("examinedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Belgrade') AS d, COUNT(*) AS n
    FROM "Examination" WHERE "clinicId" = ${clinicId} AND "examinedAt" >= ${from} AND "examinedAt" < ${to}
    GROUP BY 1 ORDER BY 1`;
  const series: { day: string; revenue: number; exams: number }[] = [];
  const key = (d: Date) => ymd(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const revMap = new Map(perDay.map((r) => [key(r.d), num(r.v)]));
  const exMap = new Map(examsPerDay.map((r) => [key(r.d), Number(r.n)]));
  for (let d = new Date(from); d < to && series.length < 400; d = addDays(d, 1)) {
    const k = ymd(d);
    series.push({ day: k, revenue: revMap.get(k) ?? 0, exams: exMap.get(k) ?? 0 });
  }

  const byStatus = await prisma.appointment.groupBy({ by: ["status"], where: { clinicId, ...docFilter, startsAt: { gte: from, lt: to } }, _count: true });

  const byDept = await prisma.$queryRaw<{ id: string; nameSq: string; nameEn: string; color: string; exams: bigint; revenue: Prisma.Decimal | null }[]>`
    SELECT d.id, d."nameSq", d."nameEn", d.color,
      (SELECT COUNT(*) FROM "Examination" e WHERE e."departmentId" = d.id AND e."examinedAt" >= ${from} AND e."examinedAt" < ${to}) AS exams,
      (SELECT SUM(ii."lineTotal") FROM "InvoiceItem" ii JOIN "Invoice" i ON i.id = ii."invoiceId"
         WHERE ii."departmentId" = d.id AND i.status NOT IN ('CANCELLED','DRAFT') AND i."issueDate" >= ${from} AND i."issueDate" < ${to}) AS revenue
    FROM "Department" d WHERE d."clinicId" = ${clinicId} AND d."isActive" = true ORDER BY exams DESC`;

  const byDoctor = await prisma.$queryRaw<{ id: string; title: string | null; firstName: string; lastName: string; exams: bigint; appts: bigint; revenue: Prisma.Decimal | null }[]>`
    SELECT u.id, u.title, u."firstName", u."lastName",
      (SELECT COUNT(*) FROM "Examination" e WHERE e."doctorId" = u.id AND e."examinedAt" >= ${from} AND e."examinedAt" < ${to}) AS exams,
      (SELECT COUNT(*) FROM "Appointment" a WHERE a."doctorId" = u.id AND a."startsAt" >= ${from} AND a."startsAt" < ${to} AND a.status <> 'CANCELLED') AS appts,
      (SELECT SUM(ii."lineTotal") FROM "InvoiceItem" ii JOIN "Invoice" i ON i.id = ii."invoiceId"
         WHERE ii."doctorId" = u.id AND i.status NOT IN ('CANCELLED','DRAFT') AND i."issueDate" >= ${from} AND i."issueDate" < ${to}) AS revenue
    FROM "User" u JOIN "Role" r ON r.id = u."roleId"
    WHERE u."clinicId" = ${clinicId} AND r.key = 'DOCTOR' AND u."isActive" = true ORDER BY exams DESC`;

  const genderRows = await prisma.patient.groupBy({ by: ["gender"], where: { clinicId, isActive: true }, _count: true });
  const ages = await prisma.$queryRaw<{ g: string; n: bigint }[]>`
    SELECT CASE WHEN a < 18 THEN '0–17' WHEN a < 35 THEN '18–34' WHEN a < 50 THEN '35–49' WHEN a < 65 THEN '50–64' ELSE '65+' END AS g, COUNT(*) AS n
    FROM (SELECT date_part('year', age(now(), "birthDate")) AS a FROM "Patient" WHERE "clinicId" = ${clinicId} AND "isActive" = true AND "birthDate" IS NOT NULL) x
    GROUP BY 1 ORDER BY 1`;

  const recentExams = await prisma.examination.findMany({
    where: { clinicId, ...docFilter }, orderBy: { examinedAt: "desc" }, take: 8,
    include: { patient: { select: { id: true, firstName: true, lastName: true } }, doctor: { select: { title: true, lastName: true } }, diagnoses: { where: { isPrimary: true }, take: 1 }, department: true },
  });

  return {
    patients, newPatients, todayAppts, upcomingCount, upcomingList, exams, owed,
    revenue: { daily: num(daily), monthly: num(monthly), annual: num(annual), range: num(inRange) },
    series, byStatus: byStatus.map((s) => ({ status: s.status, n: s._count })),
    byDept: byDept.map((d) => ({ ...d, exams: Number(d.exams), revenue: num(d.revenue) })).filter((d) => d.exams > 0 || d.revenue > 0),
    byDoctor: byDoctor.map((d) => ({ ...d, exams: Number(d.exams), appts: Number(d.appts), revenue: num(d.revenue) })),
    gender: genderRows.map((g) => ({ gender: g.gender ?? "O", n: g._count })),
    ages: ages.map((a) => ({ group: a.g, n: Number(a.n) })),
    recentExams,
  };
}
