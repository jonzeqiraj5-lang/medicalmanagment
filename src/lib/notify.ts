import { prisma } from "@/lib/db";

/** Sends due reminders through the configured provider. Only the "log" provider ships with the app:
 *  it records the message as sent without contacting any external gateway. An SMS gateway contract
 *  is clinic-specific and must be integrated separately. */
export async function dispatchDue(clinicId: string, now = new Date()) {
  const provider = process.env.SMS_PROVIDER ?? "log";
  const due = await prisma.notification.findMany({ where: { clinicId, status: "PENDING", scheduledFor: { lte: now } }, take: 200 });
  let sent = 0, failed = 0;
  for (const n of due) {
    if (provider === "log") {
      console.info(`[sms:log] to=${n.recipient.replace(/\d(?=\d{3})/g, "•")} len=${n.body.length}`);
      await prisma.notification.update({ where: { id: n.id }, data: { status: "SENT", sentAt: now } });
      if (n.appointmentId) await prisma.appointment.update({ where: { id: n.appointmentId }, data: { reminderSent: true } });
      sent++;
    } else {
      await prisma.notification.update({ where: { id: n.id }, data: { status: "FAILED", error: `provider ${provider} not configured` } });
      failed++;
    }
  }
  return { sent, failed, provider };
}
