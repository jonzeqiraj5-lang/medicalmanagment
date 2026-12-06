import { z } from "zod";
import { normalizeKosovoPhone } from "@/lib/format";

const optStr = (max = 500) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const optNum = (min: number, max: number) =>
  z.union([z.number(), z.string()]).optional().nullable().transform((v, c) => {
    if (v === "" || v == null) return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
    if (!Number.isFinite(n) || n < min || n > max) { c.addIssue({ code: "custom", message: `${min}–${max}` }); return z.NEVER; }
    return n;
  });
const optInt = (min: number, max: number) => optNum(min, max).transform((v) => (v == null ? null : Math.round(v)));
const optDate = z.string().optional().nullable().transform((v, c) => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) { c.addIssue({ code: "custom", message: "date" }); return z.NEVER; }
  return d;
});
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const money = z.union([z.number(), z.string()]).transform((v, c) => {
  const s = String(v).trim().replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) { c.addIssue({ code: "custom", message: "amount" }); return z.NEVER; }
  return s;
});

export const patientSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  parentName: optStr(80),
  personalNumber: z.string().trim().max(20).optional().nullable().transform((v, c) => {
    if (!v) return null;
    if (!/^\d{6,20}$/.test(v)) { c.addIssue({ code: "custom", message: "digits" }); return z.NEVER; }
    return v;
  }),
  birthDate: z.string().optional().nullable().transform((v, c) => {
    if (!v) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { c.addIssue({ code: "custom", message: "date" }); return z.NEVER; }
    const d = new Date(v + "T00:00:00Z");
    if (d > new Date()) { c.addIssue({ code: "custom", message: "future" }); return z.NEVER; }
    return d;
  }),
  gender: z.enum(["M", "F", "O"]).optional().nullable(),
  address: optStr(200), city: optStr(80),
  phone: z.string().trim().max(30).optional().nullable().transform((v, c) => {
    if (!v) return null;
    const n = normalizeKosovoPhone(v);
    if (!n) { c.addIssue({ code: "custom", message: "patients.invalidPhone" }); return z.NEVER; }
    return n;
  }),
  email: z.string().trim().email().max(120).optional().nullable().or(z.literal("")).transform((v) => v || null),
  occupation: optStr(100), bloodGroup: z.enum(["0+", "0-", "A+", "A-", "B+", "B-", "AB+", "AB-"]).optional().nullable().or(z.literal("")).transform((v) => v || null),
  allergies: optStr(1000), chronicDiseases: optStr(2000), medicalHistory: optStr(5000), familyHistory: optStr(3000),
  surgicalHistory: optStr(3000), medicationHistory: optStr(3000), notes: optStr(3000),
  heightCm: optNum(30, 250), weightKg: optNum(1, 400),
});

export const appointmentSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  departmentId: z.string().optional().nullable().transform((v) => v || null),
  serviceId: z.string().optional().nullable().transform((v) => v || null),
  locationId: z.string().optional().nullable().transform((v) => v || null),
  startsAt: z.string().transform((v, c) => { const d = new Date(v); if (isNaN(d.getTime())) { c.addIssue({ code: "custom", message: "date" }); return z.NEVER; } return d; }),
  durationMin: z.coerce.number().int().min(5).max(480),
  notes: optStr(2000),
  status: z.enum(["SCHEDULED", "CONFIRMED", "ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"]).optional(),
  reminderHours: z.coerce.number().int().min(0).max(168).optional().default(24),
  force: z.boolean().optional(),
});

export const examSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().optional(),
  departmentId: z.string().optional().nullable().transform((v) => v || null),
  appointmentId: z.string().optional().nullable().transform((v) => v || null),
  templateId: z.string().optional().nullable().transform((v) => v || null),
  examinedAt: optDate,
  chiefComplaint: optStr(3000), anamnesis: optStr(5000), presentIllness: optStr(5000), previousIllnesses: optStr(3000),
  clinicalExam: optStr(5000), physicalExam: optStr(5000),
  bpSystolic: optInt(40, 300), bpDiastolic: optInt(20, 200), heartRate: optInt(20, 300), respiratoryRate: optInt(4, 80),
  temperatureC: optNum(30, 45), spo2: optInt(40, 100), heightCm: optNum(30, 250), weightKg: optNum(1, 400),
  differentialDiagnosis: optStr(3000), labRequestsNote: optStr(3000), diagnosticProcedures: optStr(3000),
  treatmentPlan: optStr(5000), recommendations: optStr(5000), followUpDate: optDate,
  customValues: z.record(z.union([z.string(), z.number(), z.null()])).optional().default({}),
  diagnoses: z.array(z.object({ icdCode: z.string().max(10).optional().nullable(), description: z.string().trim().min(1).max(300), isPrimary: z.boolean().optional() })).max(20).default([]),
});

export const rxItemSchema = z.object({
  medicationId: z.string().optional().nullable().transform((v) => v || null),
  medicationName: z.string().trim().min(1).max(200),
  form: optStr(80), strength: optStr(80),
  dosage: z.string().trim().min(1).max(120),
  frequency: z.string().trim().min(1).max(120),
  route: z.string().trim().min(1).max(40),
  durationDays: optInt(1, 365),
  quantity: optStr(60), instructions: optStr(500),
});
export const rxSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().optional().nullable().transform((v) => v || null),
  examinationId: z.string().optional().nullable().transform((v) => v || null),
  notes: optStr(2000),
  items: z.array(rxItemSchema).min(1).max(20),
});

export const invoiceSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().optional().nullable().transform((v) => v || null),
  issueDate: optDate, dueDate: optDate,
  invoiceDiscount: money.optional().default("0"),
  notes: optStr(2000),
  items: z.array(z.object({
    serviceId: z.string().optional().nullable().transform((v) => v || null),
    description: z.string().trim().min(1).max(200),
    quantity: money, unitPrice: money, discountPct: money.optional().default("0"),
    doctorId: z.string().optional().nullable().transform((v) => v || null),
    departmentId: z.string().optional().nullable().transform((v) => v || null),
  })).min(1).max(50),
});

export const paymentSchema = z.object({
  amount: money,
  method: z.enum(["CASH", "CARD", "BANK_TRANSFER"]),
  reference: optStr(120), notes: optStr(500),
});

export const TEMPLATE_TEXT_KEYS = ["chiefComplaint", "anamnesis", "presentIllness", "previousIllnesses", "clinicalExam", "physicalExam", "differentialDiagnosis", "diagnosticProcedures", "treatmentPlan", "recommendations"] as const;
export const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  departmentId: z.string().optional().nullable().transform((v) => v || null),
  isActive: z.boolean().default(true),
  defaults: z.object(Object.fromEntries(TEMPLATE_TEXT_KEYS.map((k) => [k, z.string().max(5000).optional()]))).default({}),
  customFields: z.array(z.object({
    key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), label: z.string().trim().min(1).max(80),
    type: z.enum(["text", "number", "select", "textarea"]), options: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  })).max(30).default([]),
});

const decStr = z.union([z.number(), z.string()]).optional().nullable().transform((v, c) => {
  if (v === "" || v == null) return null;
  const s = String(v).trim().replace(",", ".");
  if (!/^-?\d+(\.\d{1,4})?$/.test(s)) { c.addIssue({ code: "custom", message: "number" }); return z.NEVER; }
  return s;
});
export const labTestSchema = z.object({
  code: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  unit: optStr(30), sampleType: z.string().trim().min(1).max(40).default("Gjak"),
  price: money.default("0"),
  departmentId: z.string().optional().nullable().transform((v) => v || null),
  isActive: z.boolean().default(true),
  ranges: z.array(z.object({
    sex: z.enum(["M", "F"]).optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
    ageMinYears: z.coerce.number().min(0).max(150).default(0), ageMaxYears: z.coerce.number().min(0).max(150).default(150),
    low: decStr, high: decStr, criticalLow: decStr, criticalHigh: decStr, text: optStr(120),
  }).refine((r) => r.ageMinYears < r.ageMaxYears, { message: "age" })).max(20).default([]),
});

export { optStr, optNum, optInt, optDate };
