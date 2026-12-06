import { describe, it, expect } from "vitest";
import { normalizeKosovoPhone, fmtMoney, fmtDate, fmtTime, fmtDateTime, ageYears } from "@/lib/format";

describe("Kosovo phone numbers", () => {
  it("normalizes local and international forms", () => {
    expect(normalizeKosovoPhone("044 123 456")).toBe("+383 44 123 456");
    expect(normalizeKosovoPhone("+38349123456")).toBe("+383 49 123 456");
    expect(normalizeKosovoPhone("00383 38 000 000")).toBe("+383 38 000 000");
    expect(normalizeKosovoPhone("045-555-111")).toBe("+383 45 555 111");
  });
  it("keeps foreign numbers and rejects invalid input", () => {
    expect(normalizeKosovoPhone("+41791234567")).toBe("+41791234567");
    expect(normalizeKosovoPhone("12345")).toBeNull();
  });
});

describe("Albanian formats", () => {
  it("formats euros with comma decimals", () => {
    expect(fmtMoney("2077.5")).toBe("2.077,50 €");
    expect(fmtMoney(0)).toBe("0,00 €");
  });
  it("formats DD.MM.YYYY and 24h time in Europe/Belgrade", () => {
    const d = new Date("2026-12-06T21:30:00Z"); // 22:30 local (CET)
    expect(fmtDate(d)).toBe("06.12.2026");
    expect(fmtTime(d)).toBe("22:30");
    expect(fmtDateTime(new Date("2026-07-01T06:05:00Z"))).toBe("01.07.2026 08:05"); // CEST
  });
  it("computes age in full years", () => {
    expect(ageYears(new Date("2000-12-07T00:00:00Z"), new Date("2026-12-06T12:00:00Z"))).toBe(25);
    expect(ageYears(new Date("2000-12-06T00:00:00Z"), new Date("2026-12-06T12:00:00Z"))).toBe(26);
  });
});
