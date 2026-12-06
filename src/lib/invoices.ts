import type { Prisma } from "@prisma/client";
import { HttpError, type Ctx } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { invoiceTotals, lineTotal, dec } from "@/lib/finance";
import { nextInvoiceNumber } from "@/lib/numbering";

type Tx = Prisma.TransactionClient;
export type InvoiceLine = { serviceId?: string | null; description: string; quantity: string | number; unitPrice: string | number; discountPct?: string | number; doctorId?: string | null; departmentId?: string | null };

/** Creates an issued invoice with exact decimal totals (VAT only when the clinic enabled it). */
export async function createInvoice(tx: Tx, ctx: Ctx, d: { patientId: string; doctorId?: string | null; issueDate?: Date | null; dueDate?: Date | null; invoiceDiscount?: string | number; notes?: string | null; items: InvoiceLine[] }) {
  const clinic = await tx.clinic.findUniqueOrThrow({ where: { id: ctx.clinicId }, select: { vatEnabled: true, vatRate: true } });
  const rate = clinic.vatEnabled ? clinic.vatRate : dec(0);
  const totals = invoiceTotals(d.items, d.invoiceDiscount ?? 0, rate);
  return tx.invoice.create({
    data: {
      clinicId: ctx.clinicId, number: await nextInvoiceNumber(tx, ctx.clinicId), patientId: d.patientId, doctorId: d.doctorId ?? null,
      issueDate: d.issueDate ?? new Date(), dueDate: d.dueDate ?? null, status: "ISSUED", notes: d.notes ?? null,
      subtotal: totals.subtotal, discountTotal: totals.discountTotal, taxRate: rate, taxTotal: totals.taxTotal, total: totals.total,
      items: {
        create: d.items.map((l) => ({
          serviceId: l.serviceId ?? null, description: l.description, quantity: dec(l.quantity), unitPrice: dec(l.unitPrice), discountPct: dec(l.discountPct ?? 0),
          lineTotal: lineTotal(l), doctorId: l.doctorId ?? d.doctorId ?? null, departmentId: l.departmentId ?? null,
        })),
      },
    },
  });
}

export async function assertInvoiceRefs(clinicId: string, d: { patientId: string; doctorId: string | null; items: { serviceId: string | null; doctorId: string | null; departmentId: string | null }[] }) {
  const p = await prisma.patient.findFirst({ where: { id: d.patientId, clinicId }, select: { id: true } });
  if (!p) throw new HttpError(400, "validation", { patientId: ["invalid"] });
  const docs = [...new Set([d.doctorId, ...d.items.map((i) => i.doctorId)].filter(Boolean))] as string[];
  if (docs.length && (await prisma.user.count({ where: { id: { in: docs }, clinicId } })) !== docs.length) throw new HttpError(400, "validation", { doctorId: ["invalid"] });
  const svcs = [...new Set(d.items.map((i) => i.serviceId).filter(Boolean))] as string[];
  if (svcs.length && (await prisma.service.count({ where: { id: { in: svcs }, clinicId } })) !== svcs.length) throw new HttpError(400, "validation", { items: ["service"] });
  const deps = [...new Set(d.items.map((i) => i.departmentId).filter(Boolean))] as string[];
  if (deps.length && (await prisma.department.count({ where: { id: { in: deps }, clinicId } })) !== deps.length) throw new HttpError(400, "validation", { items: ["department"] });
}

