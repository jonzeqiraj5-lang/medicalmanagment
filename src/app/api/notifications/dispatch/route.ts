import { prisma } from "@/lib/db";
import { route } from "@/lib/api";
import { dispatchDue } from "@/lib/notify";
import { audit } from "@/lib/audit";

/** Queue overview of reminders. */
export const GET = route(["appointments.read"], async (_req, ctx) => {
  const [pending, sent, items] = await Promise.all([
    prisma.notification.count({ where: { clinicId: ctx.clinicId, status: "PENDING" } }),
    prisma.notification.count({ where: { clinicId: ctx.clinicId, status: "SENT" } }),
    prisma.notification.findMany({
      where: { clinicId: ctx.clinicId, status: "PENDING" }, orderBy: { scheduledFor: "asc" }, take: 30,
      select: { id: true, scheduledFor: true, status: true, appointment: { select: { startsAt: true, patient: { select: { firstName: true, lastName: true } } } } },
    }),
  ]);
  return { pending, sent, items, provider: process.env.SMS_PROVIDER ?? "log" };
});

/** Sends reminders that are due now. */
export const POST = route(["appointments.write"], async (_req, ctx) => {
  const r = await dispatchDue(ctx.clinicId);
  await audit(ctx, { action: "DISPATCH", entity: "Notification", details: r });
  return r;
});
