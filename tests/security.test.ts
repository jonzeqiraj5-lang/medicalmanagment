import { describe, it, expect } from "vitest";
import { encryptText, decryptText, encryptBuffer, decryptBuffer, blindIndex, safeEqual } from "@/lib/crypto";
import { hashPassword, verifyPassword, passwordPolicyError } from "@/lib/auth/password";
import { SYSTEM_ROLES, PERMISSIONS, isPermission } from "@/lib/auth/permissions";
import { userSchema, roleSchema, hoursSchema } from "@/lib/adminSchemas";

describe("encryption at rest", () => {
  it("round-trips text and binary with AES-256-GCM and random IVs", () => {
    const a = encryptText("1234567890"), b = encryptText("1234567890");
    expect(a).not.toBe(b);
    expect(decryptText(a)).toBe("1234567890");
    expect(decryptBuffer(encryptBuffer(Buffer.from("ëç PDF"))).toString()).toBe("ëç PDF");
  });
  it("detects tampering", () => {
    const enc = encryptText("secret");
    const parts = enc.split(":");
    parts[3] = Buffer.from("xxxx").toString("base64");
    expect(() => decryptText(parts.join(":"))).toThrow();
  });
  it("produces deterministic blind indexes for exact-match search", () => {
    expect(blindIndex("1234567890")).toBe(blindIndex("1234567890"));
    expect(blindIndex("1234567890")).not.toBe(blindIndex("1234567891"));
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
  });
});

describe("passwords", () => {
  it("hashes with Argon2id and verifies", async () => {
    const h = await hashPassword("Kosove2026!x");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "Kosove2026!x")).toBe(true);
    expect(await verifyPassword(h, "wrong-password")).toBe(false);
    expect(await verifyPassword("garbage", "x")).toBe(false);
  });
  it("enforces the minimum policy", () => {
    expect(passwordPolicyError("short1")).toBe("auth.pwTooShort");
    expect(passwordPolicyError("onlyletterslong")).toBe("auth.pwWeak");
    expect(passwordPolicyError("Shkronja12345")).toBeNull();
  });
});

describe("role-based access control", () => {
  const role = (k: string) => SYSTEM_ROLES.find((r) => r.key === k)!.permissions;
  it("only physicians can finalize examinations and approve prescriptions", () => {
    for (const k of ["NURSE", "RECEPTIONIST", "LAB_TECH", "ACCOUNTANT"]) {
      expect(role(k)).not.toContain("exams.finalize");
      expect(role(k)).not.toContain("prescriptions.finalize");
    }
    expect(role("DOCTOR")).toEqual(expect.arrayContaining(["exams.finalize", "prescriptions.finalize"]));
  });
  it("keeps clinical and financial duties separated", () => {
    expect(role("LAB_TECH").some((p) => p.startsWith("finance."))).toBe(false);
    expect(role("ACCOUNTANT").some((p) => p.startsWith("exams.") || p.startsWith("prescriptions."))).toBe(false);
    expect(role("RECEPTIONIST")).not.toContain("finance.refund");
    expect(role("DOCTOR")).not.toContain("admin.users");
  });
  it("uses only known permission keys", () => {
    for (const r of SYSTEM_ROLES) expect(r.permissions.every(isPermission)).toBe(true);
    expect(roleSchema.safeParse({ nameSq: "Rol", nameEn: "Role", permissions: ["admin.everything"] }).success).toBe(false);
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });
});

describe("admin input validation", () => {
  const user = { username: "dr.test", firstName: "A", lastName: "B", color: "#06B8B7", roleId: "r", departmentIds: [], locale: "sq", schedule: [] };
  it("validates usernames and schedules", () => {
    expect(userSchema.safeParse(user).success).toBe(true);
    expect(userSchema.safeParse({ ...user, username: "a b<script>" }).success).toBe(false);
    expect(userSchema.safeParse({ ...user, schedule: [{ weekday: 1, startTime: "16:00", endTime: "08:00" }] }).success).toBe(false);
  });
  it("rejects opening hours that close before they open", () => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, openTime: "08:00", closeTime: "16:00", isClosed: false }));
    expect(hoursSchema.safeParse({ days }).success).toBe(true);
    expect(hoursSchema.safeParse({ days: days.map((d, i) => (i === 0 ? { ...d, closeTime: "07:00" } : d)) }).success).toBe(false);
  });
});
