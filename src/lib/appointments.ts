import type { Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "@/lib/auth/context";
import { fmtDate, fmtTime } from "@/lib/format";

type Db = PrismaClient | Prisma.TransactionClient;
const ACTIVE = ["SCHEDULED", "CONFIRMED", "ARRIVED", "IN_PROGRESS"] as const;

const hm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const isoWeekday = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Overlap prevention: a doctor cannot hold two active appointments that intersect in time. */
export async function assertNoOverlap(db: Db, a: { clinicId: string; doctorId: string; startsAt: Date; endsAt: Date; excludeId?: string }) {
  const clash = await db.appointment.findFirst({
    where: {
      clinicId: a.clinicId, doctorId: a.doctorId, status: { in: [...ACTIVE] },
      startsAt: { lt: a.endsAt }, endsAt: { gt: a.startsAt },
      ...(a.excludeId ? { id: { not: a.excludeId } } : {}),
    },
    select: { id: true, startsAt: true, endsAt: true },
  });
  if (clash) throw new HttpError(409, "appointments.overlap", { id: clash.id, startsAt: clash.startsAt, endsAt: clash.endsAt });
}

/** Availability: the slot must fall inside one of the doctor's schedule blocks for that weekday
 *  (when the doctor has a schedule configured). Staff may override with force=true. */
export async function assertWithinSchedule(db: Db, doctorId: string, startsAt: Date, endsAt: Date) {
  const blocks = await db.doctorSchedule.findMany({ where: { userId: doctorId } });
  if (!blocks.length) return;
  if (startsAt.toDateString() !== new Date(endsAt.getTime() - 1).toDateString()) throw new HttpError(409, "appointments.outsideHours");
  const wd = isoWeekday(startsAt), s = hm(startsAt), e = hm(new Date(endsAt.getTime() - 1));
  const ok = blocks.some((b) => b.weekday === wd && b.startTime <= s && e < b.endTime);
  if (!ok) throw new HttpError(409, "appointments.outsideHours");
}

/** Validates doctor/department/service/location ids against the clinic (tenant isolation). */
export async function assertRefs(db: Db, clinicId: string, d: { patientId?: string; doctorId?: string; departmentId?: string | null; serviceId?: string | null; locationId?: string | null }) {
  const checks: Promise<unknown>[] = [];
  const need = (p: Promise<unknown>, field: string) => checks.push(p.then((r) => { if (!r) throw new HttpError(400, "validation", { [field]: ["invalid"] }); }));
  if (d.patientId) need(db.patient.findFirst({ where: { id: d.patientId, clinicId, isActive: true }, select: { id: true } }), "patientId");
  if (d.doctorId) need(db.user.findFirst({ where: { id: d.doctorId, clinicId, isActive: true, role: { key: "DOCTOR" } }, select: { id: true } }), "doctorId");
  if (d.departmentId) need(db.department.findFirst({ where: { id: d.departmentId, clinicId }, select: { id: true } }), "departmentId");
  if (d.serviceId) need(db.service.findFirst({ where: { id: d.serviceId, clinicId }, select: { id: true } }), "serviceId");
  if (d.locationId) need(db.location.findFirst({ where: { id: d.locationId, clinicId }, select: { id: true } }), "locationId");
  await Promise.all(checks);
}

/** (Re)schedules the SMS reminder for an appointment. Requires a phone number and an active
 *  SMS_REMINDERS consent; otherwise no reminder is queued. */
export async function scheduleReminder(db: Db, apptId: string, reminderHours: number) {
  const a = await db.appointment.findUnique({
    where: { id: apptId },
    include: { patient: { include: { consents: { where: { type: "SMS_REMINDERS", granted: true, revokedAt: null }, take: 1 } } }, clinic: true },
  });
  if (!a) return;
  await db.notification.updateMany({ where: { appointmentId: a.id, status: "PENDING" }, data: { status: "SKIPPED", error: "rescheduled" } });
  if (!reminderHours || !a.patient.phone || !a.patient.consents.length || !ACTIVE.includes(a.status as (typeof ACTIVE)[number])) {
    await db.appointment.update({ where: { id: a.id }, data: { reminderAt: null, reminderSent: false } });
    return;
  }
  const at = new Date(Math.max(Date.now(), a.startsAt.getTime() - reminderHours * 3600_000));
  await db.appointment.update({ where: { id: a.id }, data: { reminderAt: at, reminderSent: false } });
  await db.notification.create({
    data: {
      clinicId: a.clinicId, appointmentId: a.id, channel: "SMS", recipient: a.patient.phone, scheduledFor: at,
      body: `Përshëndetje ${a.patient.firstName}, ju kujtojmë terminin tuaj më ${fmtDate(a.startsAt)} në orën ${fmtTime(a.startsAt)} në ${a.clinic.name}.`,
    },
  });
}

/** Skips any queued reminders (cancellation / no-show). */
export const cancelReminders = (db: Db, apptId: string) =>
  db.notification.updateMany({ where: { appointmentId: apptId, status: "PENDING" }, data: { status: "SKIPPED", error: "cancelled" } });

export const apptInclude = {
  patient: { select: { id: true, code: true, firstName: true, lastName: true, phone: true } },
  doctor: { select: { id: true, title: true, firstName: true, lastName: true, color: true } },
  department: { select: { id: true, nameSq: true, nameEn: true, color: true } },
  service: { select: { id: true, name: true } },
  location: { select: { id: true, name: true } },
} as const;
