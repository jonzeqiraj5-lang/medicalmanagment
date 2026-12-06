import { z } from "zod";
import { optStr, optInt, money } from "@/lib/validators";
import { PERMISSIONS } from "@/lib/auth/permissions";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const clinicSchema = z.object({
  name: z.string().trim().min(2).max(120), legalName: optStr(160), businessNumber: optStr(40), fiscalNumber: optStr(40), vatNumber: optStr(40),
  address: optStr(200), city: optStr(80), phone: optStr(40), email: z.string().trim().email().max(120).optional().nullable().or(z.literal("")).transform((v) => v || null),
  website: optStr(120), bankName: optStr(80), bankAccount: optStr(60),
  defaultLocale: z.enum(["sq", "en"]), vatEnabled: z.boolean(), vatRate: money.refine((v) => Number(v) >= 0 && Number(v) <= 100, "0–100"),
  invoicePrefix: z.string().trim().regex(/^[A-Z0-9-]{1,10}$/i), invoiceFooter: optStr(500),
  sessionTimeoutMin: z.coerce.number().int().min(5).max(480), retentionYears: z.coerce.number().int().min(1).max(100),
  require2fa: z.boolean(), slotMinutes: z.coerce.number().int().refine((v) => [10, 15, 20, 30, 45, 60].includes(v)),
});

export const locationSchema = z.object({ name: z.string().trim().min(1).max(100), address: optStr(200), city: optStr(80), phone: optStr(40), isActive: z.boolean().default(true) });

export const hoursSchema = z.object({
  locationId: z.string().nullable().optional(),
  days: z.array(z.object({ weekday: z.number().int().min(1).max(7), openTime: hhmm, closeTime: hhmm, isClosed: z.boolean() })).length(7),
}).refine((d) => d.days.every((x) => x.isClosed || x.openTime < x.closeTime), { message: "hours", path: ["days"] });

export const departmentSchema = z.object({ code: z.string().trim().regex(/^[A-Z0-9-]{2,12}$/i), nameSq: z.string().trim().min(2).max(80), nameEn: z.string().trim().min(2).max(80), description: optStr(300), color, isActive: z.boolean().default(true) });

export const serviceSchema = z.object({
  code: z.string().trim().regex(/^[A-Z0-9-]{2,16}$/i), name: z.string().trim().min(2).max(120),
  category: z.enum(["CONSULTATION", "PROCEDURE", "LAB", "IMAGING", "OTHER"]), price: money.refine((v) => Number(v) >= 0, "≥0"),
  durationMin: z.coerce.number().int().min(5).max(480), departmentId: z.string().nullable().optional(), isActive: z.boolean().default(true),
});

const schedule = z.array(z.object({ weekday: z.number().int().min(1).max(7), startTime: hhmm, endTime: hhmm })).max(21)
  .refine((s) => s.every((x) => x.startTime < x.endTime), { message: "hours" });

export const userSchema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/), email: z.string().trim().email().max(120).optional().nullable().or(z.literal("")).transform((v) => v || null),
  firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60), title: optStr(20), phone: optStr(40),
  licenseNumber: optStr(40), specialty: optStr(80), color, roleId: z.string().min(1), departmentIds: z.array(z.string()).max(30),
  locale: z.enum(["sq", "en"]), schedule, isActive: z.boolean().default(true),
  password: z.string().max(200).optional(), // required on create only
});

export const roleSchema = z.object({ nameSq: z.string().trim().min(2).max(60), nameEn: z.string().trim().min(2).max(60), permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length) });

export const DOC_TYPES = ["EXAM_REPORT", "PRESCRIPTION", "LAB_REPORT", "CERTIFICATE", "REFERRAL", "HISTORY", "INVOICE", "RECEIPT", "FINANCIAL_REPORT", "REPORT"] as const;
export const docTemplateSchema = z.object({
  type: z.enum(DOC_TYPES), departmentId: z.string().nullable().optional(), title: z.string().trim().min(2).max(120),
  headerText: optStr(500), introText: optStr(1000), footerText: optStr(300), signatureLabel: z.string().trim().min(1).max(80),
  showLogo: z.boolean(), showSignature: z.boolean(), accentColor: color,
});

export const passwordChangeSchema = z.object({ current: z.string().min(1).max(200), next: z.string().min(1).max(200) });
export { optInt };
