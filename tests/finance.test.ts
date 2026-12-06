import { describe, it, expect } from "vitest";
import { Prisma } from "@prisma/client";
import { lineTotal, invoiceTotals, invoiceStatus, balanceDue, dec } from "@/lib/finance";

const D = (v: string | number) => new Prisma.Decimal(v);

describe("exact money arithmetic", () => {
  it("avoids binary floating point errors", () => {
    expect(lineTotal({ quantity: 3, unitPrice: "0.10" }).toString()).toBe("0.3");
    expect(dec("0.1").plus("0.2").toString()).toBe("0.3");
  });
  it("applies a line discount and rounds half-up to cents", () => {
    expect(lineTotal({ quantity: 1, unitPrice: "50.00", discountPct: 10 }).toFixed(2)).toBe("45.00");
    expect(lineTotal({ quantity: 1, unitPrice: "10.05", discountPct: 50 }).toFixed(2)).toBe("5.03"); // 5.025 → 5.03
  });
  it("computes invoice totals with line discount, invoice discount and optional VAT", () => {
    const lines = [{ quantity: 1, unitPrice: "15.00" }, { quantity: 1, unitPrice: "50.00", discountPct: 10 }];
    const noVat = invoiceTotals(lines);
    expect(noVat.subtotal.toFixed(2)).toBe("65.00");
    expect(noVat.discountTotal.toFixed(2)).toBe("5.00");
    expect(noVat.taxTotal.toFixed(2)).toBe("0.00");
    expect(noVat.total.toFixed(2)).toBe("60.00");
    const vat = invoiceTotals(lines, "10", "18");
    expect(vat.discountTotal.toFixed(2)).toBe("15.00");
    expect(vat.taxTotal.toFixed(2)).toBe("9.00"); // 18% of 50.00
    expect(vat.total.toFixed(2)).toBe("59.00");
  });
  it("never lets the invoice discount exceed the net amount", () => {
    expect(invoiceTotals([{ quantity: 1, unitPrice: "20" }], "100").total.toFixed(2)).toBe("0.00");
  });
});

describe("invoice status and balance", () => {
  const total = D("60.00");
  it("tracks partial payment, full payment and refunds", () => {
    expect(invoiceStatus(total, D(0), D(0), "ISSUED")).toBe("ISSUED");
    expect(invoiceStatus(total, D("25.50"), D(0), "ISSUED")).toBe("PARTIALLY_PAID");
    expect(invoiceStatus(total, D("65.50"), D("5.50"), "PARTIALLY_PAID")).toBe("PAID");
    expect(invoiceStatus(total, D("60"), D("60"), "PAID")).toBe("REFUNDED");
    expect(invoiceStatus(total, D("60"), D(0), "CANCELLED")).toBe("CANCELLED");
  });
  it("computes the balance due and never goes negative", () => {
    expect(balanceDue(total, D("25.50"), D(0)).toFixed(2)).toBe("34.50");
    expect(balanceDue(total, D("25.50"), D("5.50")).toFixed(2)).toBe("40.00");
    expect(balanceDue(total, D("80"), D(0)).toFixed(2)).toBe("0.00");
  });
});
