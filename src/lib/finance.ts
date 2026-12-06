import { Prisma, type InvoiceStatus } from "@prisma/client";

// Exact decimal arithmetic for all monetary values (Prisma.Decimal = decimal.js). Never use floats.
const D = Prisma.Decimal;
export type Dec = Prisma.Decimal;
export const dec = (v: Prisma.Decimal.Value | null | undefined) => new D(v ?? 0);
export const round2 = (v: Prisma.Decimal) => v.toDecimalPlaces(2, D.ROUND_HALF_UP);

export type LineInput = { quantity: Prisma.Decimal.Value; unitPrice: Prisma.Decimal.Value; discountPct?: Prisma.Decimal.Value };

export function lineTotal(l: LineInput): Prisma.Decimal {
  const gross = dec(l.quantity).mul(dec(l.unitPrice));
  const disc = gross.mul(dec(l.discountPct ?? 0)).div(100);
  return round2(gross.minus(disc));
}

/**
 * Invoice totals. Line discounts are applied per line; an optional invoice-level discount amount
 * is subtracted before tax. VAT is applied only if the clinic enabled it (rate is configurable).
 */
export function invoiceTotals(lines: LineInput[], invoiceDiscount: Prisma.Decimal.Value = 0, taxRatePct: Prisma.Decimal.Value = 0) {
  const gross = lines.reduce((s, l) => s.plus(round2(dec(l.quantity).mul(dec(l.unitPrice)))), dec(0));
  const net = lines.reduce((s, l) => s.plus(lineTotal(l)), dec(0));
  const lineDiscounts = gross.minus(net);
  const extra = D.min(dec(invoiceDiscount), net);
  const taxable = net.minus(extra);
  const tax = round2(taxable.mul(dec(taxRatePct)).div(100));
  return {
    subtotal: round2(gross),
    discountTotal: round2(lineDiscounts.plus(extra)),
    taxTotal: tax,
    total: round2(taxable.plus(tax)),
  };
}

/** Status after payments/refunds. */
export function invoiceStatus(total: Prisma.Decimal, paid: Prisma.Decimal, refunded: Prisma.Decimal, current: InvoiceStatus): InvoiceStatus {
  if (current === "CANCELLED" || current === "DRAFT") return current;
  const net = paid.minus(refunded);
  if (refunded.gt(0) && net.lte(0)) return "REFUNDED";
  if (net.gte(total) && total.gt(0)) return "PAID";
  if (net.gt(0)) return "PARTIALLY_PAID";
  return "ISSUED";
}

export const balanceDue = (total: Prisma.Decimal, paid: Prisma.Decimal, refunded: Prisma.Decimal) =>
  round2(D.max(total.minus(paid.minus(refunded)), dec(0)));
