import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { route, body, qp } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { appointmentSchema } from "@/lib/validators";
import { assertNoOverlap, assertWithinSchedule, assertRefs, scheduleReminder, apptInclude } from "@/lib/appointments";
import { audit } from "@/lib/audit";


/** Calendar feed: appointments intersecting [from, to), optionally restricted to doctors. */
export const GET = route(["appointments.read"], async (req: NextRequest, ctx) => {
  const from = new Date(qp(req, "from") ?? ""), to = new Date(qp(req, "to") ?? "");
  if (isNaN(from.getTime()) || isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 45 * 86400_000) throw new HttpError(400, "validation");
  const doctors = qp(req, "doctors")?.split(",").filter(Boolean);
  const patientId = qp(req, "patientId");
  const rows = await prisma.appointment.findMany({
    where: {
      clinicId: ctx.clinicId, startsAt: { lt: to }, endsAt: { gt: from },
      ...(doctors?.length ? { doctorId: { in: doctors } } : {}),
      ...(patientId ? { patientId } : {}),
      ...(qp(req, "showCancelled") === "1" ? {} : { status: { notIn: ["CANCELLED"] } }),
    },
    include: apptInclude, orderBy: { startsAt: "asc" }, take: 2000,
  });
  return { items: rows };
});

export const POST = route(["appointments.write"], async (req, ctx) => {
  const d = await body(req, appointmentSchema);
  const doctorId = d.doctorId;
  await assertRefs(prisma, ctx.clinicId, d);
  const endsAt = new Date(d.startsAt.getTime() + d.durationMin * 60_000);
  const appt = await prisma.$transaction(async (tx) => {
    await assertNoOverlap(tx, { clinicId: ctx.clinicId, doctorId, startsAt: d.startsAt, endsAt });
    if (!d.force) await assertWithinSchedule(tx, doctorId, d.startsAt, endsAt);
    const a = await tx.appointment.create({
      data: {
        clinicId: ctx.clinicId, patientId: d.patientId, doctorId, departmentId: d.departmentId, serviceId: d.serviceId, locationId: d.locationId,
        startsAt: d.startsAt, endsAt, notes: d.notes, status: d.status ?? "SCHEDULED", createdById: ctx.userId,
      },
    });
    await scheduleReminder(tx, a.id, d.reminderHours);
    await tx.waitingListEntry.updateMany({ where: { clinicId: ctx.clinicId, patientId: d.patientId, status: "WAITING" }, data: { status: "SCHEDULED" } });
    return a;
  }, { isolationLevel: "Serializable" });
  await audit(ctx, { action: "CREATE", entity: "Appointment", entityId: appt.id, patientId: d.patientId });
  return { id: appt.id };
});
