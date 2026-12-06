import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { appointmentSchema } from "@/lib/validators";
import { assertNoOverlap, assertWithinSchedule, assertRefs, scheduleReminder, cancelReminders, apptInclude } from "@/lib/appointments";
import { audit, revision } from "@/lib/audit";

type P = { id: string };
const find = async (clinicId: string, id: string) => (await prisma.appointment.findFirst({ where: { id, clinicId }, include: apptInclude })) ?? notFound();

export const GET = route<P>(["appointments.read"], async (_req, ctx, { id }) => find(ctx.clinicId, id));

/** Full edit. */
export const PUT = route<P>(["appointments.write"], async (req, ctx, { id }) => {
  const before = await find(ctx.clinicId, id);
  const d = await body(req, appointmentSchema);
  await assertRefs(prisma, ctx.clinicId, d);
  const endsAt = new Date(d.startsAt.getTime() + d.durationMin * 60_000);
  const after = await prisma.$transaction(async (tx) => {
    await assertNoOverlap(tx, { clinicId: ctx.clinicId, doctorId: d.doctorId, startsAt: d.startsAt, endsAt, excludeId: id });
    if (!d.force) await assertWithinSchedule(tx, d.doctorId, d.startsAt, endsAt);
    const a = await tx.appointment.update({
      where: { id },
      data: { patientId: d.patientId, doctorId: d.doctorId, departmentId: d.departmentId, serviceId: d.serviceId, locationId: d.locationId, startsAt: d.startsAt, endsAt, notes: d.notes, ...(d.status ? { status: d.status } : {}) },
    });
    await scheduleReminder(tx, id, d.reminderHours);
    return a;
  }, { isolationLevel: "Serializable" });
  await revision(ctx, "Appointment", id, before, after);
  await audit(ctx, { action: "UPDATE", entity: "Appointment", entityId: id, patientId: after.patientId });
  return { ok: true };
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), startsAt: z.string().datetime({ offset: true }).or(z.string().datetime()), doctorId: z.string().optional(), force: z.boolean().optional() }),
  z.object({ action: z.literal("status"), status: z.enum(["SCHEDULED", "CONFIRMED", "ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"]), cancelReason: z.string().trim().max(500).optional() }),
]);

/** Drag-and-drop rescheduling and status changes. */
export const PATCH = route<P>(["appointments.write"], async (req, ctx, { id }) => {
  const before = await find(ctx.clinicId, id);
  const d = await body(req, patchSchema);
  if (d.action === "move") {
    if (["COMPLETED", "CANCELLED", "NO_SHOW"].includes(before.status)) throw new HttpError(409, "appointments.locked");
    const startsAt = new Date(d.startsAt);
    const endsAt = new Date(startsAt.getTime() + (before.endsAt.getTime() - before.startsAt.getTime()));
    const doctorId = d.doctorId ?? before.doctorId;
    if (doctorId !== before.doctorId) await assertRefs(prisma, ctx.clinicId, { doctorId });
    const hours = before.reminderAt ? Math.round((before.startsAt.getTime() - before.reminderAt.getTime()) / 3600_000) : 0;
    await prisma.$transaction(async (tx) => {
      await assertNoOverlap(tx, { clinicId: ctx.clinicId, doctorId, startsAt, endsAt, excludeId: id });
      if (!d.force) await assertWithinSchedule(tx, doctorId, startsAt, endsAt);
      await tx.appointment.update({ where: { id }, data: { startsAt, endsAt, doctorId } });
      if (hours > 0) await scheduleReminder(tx, id, hours);
    }, { isolationLevel: "Serializable" });
    await revision(ctx, "Appointment", id, { startsAt: before.startsAt, doctorId: before.doctorId }, { startsAt, doctorId });
    await audit(ctx, { action: "UPDATE", entity: "Appointment", entityId: id, patientId: before.patientId, details: { moved: true } });
    return { ok: true };
  }
  if (d.status === "CANCELLED" && !d.cancelReason) throw new HttpError(400, "validation", { cancelReason: ["required"] });
  await prisma.$transaction(async (tx) => {
    await tx.appointment.update({ where: { id }, data: { status: d.status, cancelReason: d.status === "CANCELLED" ? d.cancelReason : null } });
    if (["CANCELLED", "NO_SHOW", "COMPLETED"].includes(d.status)) await cancelReminders(tx, id);
  });
  await revision(ctx, "Appointment", id, { status: before.status }, { status: d.status });
  await audit(ctx, { action: "UPDATE", entity: "Appointment", entityId: id, patientId: before.patientId, details: { status: d.status } });
  return { ok: true };
});
