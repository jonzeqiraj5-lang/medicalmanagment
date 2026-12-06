import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { paymentSchema } from "@/lib/validators";
import { dec, invoiceStatus, balanceDue } from "@/lib/finance";
import { requireOpenSession } from "@/lib/cash";
import { audit } from "@/lib/audit";

const schema = paymentSchema.extend({ type: z.enum(["PAYMENT", "REFUND"]).default("PAYMENT") });

/** Records a (partial) payment or a refund. Cash movements are posted to today's open register. */
export const POST = route<{ id: string }>(["finance.payment"], async (req, ctx, { id }) => {
  const d = await body(req, schema);
  if (d.type === "REFUND" && !ctx.can("finance.refund")) throw new HttpError(403, "forbidden");
  const amount = dec(d.amount);
  if (amount.lte(0)) throw new HttpError(400, "validation", { amount: ["positive"] });
  const pay = await prisma.$transaction(async (tx) => {
    const inv = (await tx.invoice.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
    if (inv.status === "CANCELLED" || inv.status === "DRAFT") throw new HttpError(409, "finance.locked");
    const net = inv.paidTotal.minus(inv.refundedTotal);
    if (d.type === "PAYMENT" && amount.gt(balanceDue(inv.total, inv.paidTotal, inv.refundedTotal))) throw new HttpError(400, "finance.overpay");
    if (d.type === "REFUND" && amount.gt(net)) throw new HttpError(400, "finance.overRefund");
    const session = d.method === "CASH" ? await requireOpenSession(tx, ctx.clinicId) : null;
    const p = await tx.payment.create({
      data: { clinicId: ctx.clinicId, invoiceId: id, patientId: inv.patientId, type: d.type, method: d.method, amount, reference: d.reference, notes: d.notes, receivedById: ctx.userId, cashSessionId: session?.id ?? null },
    });
    if (session) await tx.cashEntry.create({ data: { cashSessionId: session.id, type: d.type, description: `${d.type === "REFUND" ? "Rimbursim" : "Pagesë"} ${inv.number}`, amount: d.type === "REFUND" ? amount.neg() : amount, paymentId: p.id, createdById: ctx.userId } });
    const paidTotal = d.type === "PAYMENT" ? inv.paidTotal.plus(amount) : inv.paidTotal;
    const refundedTotal = d.type === "REFUND" ? inv.refundedTotal.plus(amount) : inv.refundedTotal;
    await tx.invoice.update({ where: { id }, data: { paidTotal, refundedTotal, status: invoiceStatus(inv.total, paidTotal, refundedTotal, inv.status) } });
    return p;
  }, { isolationLevel: "Serializable" });
  await audit(ctx, { action: d.type, entity: "Payment", entityId: pay.id, patientId: pay.patientId, details: { invoiceId: id, amount: d.amount, method: d.method } });
  return { id: pay.id };
});
