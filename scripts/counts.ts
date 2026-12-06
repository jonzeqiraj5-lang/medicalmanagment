import "dotenv/config";
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const r = { patients: await p.patient.count(), appts: await p.appointment.count(), exams: await p.examination.count(), rx: await p.prescription.count(), lab: await p.labOrder.count(), invoices: await p.invoice.count(), payments: await p.payment.count(), cash: await p.cashSession.count(), users: await p.user.count(), notif: await p.notification.count() };
  console.log(r); await p.$disconnect();
})();
