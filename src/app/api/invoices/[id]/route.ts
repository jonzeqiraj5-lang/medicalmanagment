import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { invoiceSchema } from "@/lib/validators";
import { assertInvoiceRefs } from "@/lib/invoices";
import { invoiceTotals, lineTotal, dec } from "@/lib/finance";
import { audit, revision } from "@/lib/audit";

type P = { id: string };
const load = async (clinicId: string, id: string) => (await prisma.invoice.findFirst({ where: { id, clinicId }, include: { items: true, _count: { select: { payments: true } } } })) ?? notFound();

/** Editing is allowed while no payment has been recorded (afterwards: cancel and re-issue). */
export const PUT = route<P>(["finance.invoice"], async (req, ctx, { id }) => {
  const before = await load(ctx.clinicId, id);
  if (before.status === "CANCELLED" || before._count.payments > 0) throw new HttpError(409, "finance.locked");
  const d = await body(req, invoiceSchema);
  if (d.patientId !== before.patientId) throw new HttpError(400, "validation", { patientId: ["immutable"] });
  await assertInvoiceRefs(ctx.clinicId, d);
  const totals = invoiceTotals(d.items, d.invoiceDiscount, before.taxRate);
  const after = await prisma.$transaction(async (tx) => {
    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
    return tx.invoice.update({
      where: { id },
      data: {
        doctorId: d.doctorId, issueDate: d.issueDate ?? before.issueDate, dueDate: d.dueDate, notes: d.notes, ...totals,
        items: { create: d.items.map((l) => ({ serviceId: l.serviceId, description: l.description, quantity: dec(l.quantity), unitPrice: dec(l.unitPrice), discountPct: dec(l.discountPct), lineTotal: lineTotal(l), doctorId: l.doctorId ?? d.doctorId, departmentId: l.departmentId })) },
      },
      include: { items: true },
    });
  });
  await revision(ctx, "Invoice", id, before, after, before.patientId);
  await audit(ctx, { action: "UPDATE", entity: "Invoice", entityId: id, patientId: before.patientId });
  return { ok: true };
});

/** Cancellation keeps the document (numbering stays gap-free); paid invoices must be refunded first. */
export const PATCH = route<P>(["finance.invoice"], async (req, ctx, { id }) => {
  const inv = await load(ctx.clinicId, id);
  const { reason } = await body(req, z.object({ action: z.literal("cancel"), reason: z.string().trim().min(1).max(500) }));
  if (inv.status === "CANCELLED") throw new HttpError(409, "finance.locked");
  if (inv.paidTotal.minus(inv.refundedTotal).gt(0)) throw new HttpError(409, "finance.refundFirst");
  await prisma.invoice.update({ where: { id }, data: { status: "CANCELLED", notes: [inv.notes, `Anuluar: ${reason}`].filter(Boolean).join("\n") } });
  await audit(ctx, { action: "CANCEL", entity: "Invoice", entityId: id, patientId: inv.patientId, details: { reason } });
  return { ok: true };
});
