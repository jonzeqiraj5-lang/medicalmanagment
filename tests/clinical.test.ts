import { describe, it, expect } from "vitest";
import { flagFor } from "@/lib/labFlags";
import { allergyConflict } from "@/lib/allergy";
import { bmi, bmiCategory } from "@/lib/format";

describe("laboratory flags", () => {
  const hgbMale = { low: 130, high: 175, criticalLow: 70, criticalHigh: 200 };
  it("flags low, high, critical and normal values", () => {
    expect(flagFor(95, hgbMale)).toBe("L");
    expect(flagFor(150, hgbMale)).toBe("N");
    expect(flagFor(180, hgbMale)).toBe("H");
    expect(flagFor(60, hgbMale)).toBe("LL");
    expect(flagFor(210, hgbMale)).toBe("HH");
  });
  it("handles one-sided ranges, text and missing ranges", () => {
    expect(flagFor(3, { low: null, high: 5, criticalLow: null, criticalHigh: null })).toBe("N");
    expect(flagFor(12, { low: null, high: 5, criticalLow: null, criticalHigh: null })).toBe("H");
    expect(flagFor("pozitiv", hgbMale)).toBeNull();
    expect(flagFor(5, null)).toBeNull();
  });
  it("accepts decimal strings", () => {
    expect(flagFor("7.8", { low: "3.9", high: "6.1", criticalLow: null, criticalHigh: null })).toBe("H");
  });
});

describe("allergy decision support (warning only)", () => {
  it("matches drug classes across Albanian and English spellings", () => {
    expect(allergyConflict("Penicilinë", "Amoksicilinë 500 mg")).toBeTruthy();
    expect(allergyConflict("aspirin", "Ibuprofen 400 mg")).toBeTruthy();
  });
  it("matches a directly named substance and ignores unrelated drugs", () => {
    expect(allergyConflict("Paracetamol", "Paracetamol 500 mg")).toBeTruthy();
    expect(allergyConflict("Polen", "Amoksicilinë 500 mg")).toBeNull();
    expect(allergyConflict("", "Amoksicilinë")).toBeNull();
  });
});

describe("BMI", () => {
  it("computes BMI and its WHO category", () => {
    expect(bmi(180, 81)).toBe(25);
    expect(bmiCategory(bmi(180, 81))).toBe("over");
    expect(bmiCategory(bmi(170, 50))).toBe("under");
    expect(bmiCategory(22)).toBe("normal");
    expect(bmiCategory(31)).toBe("obese");
    expect(bmi(0, 80)).toBeNull();
  });
});
