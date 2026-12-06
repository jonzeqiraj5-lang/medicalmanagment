// Permission catalogue and default system roles. Permissions are checked on the server for
// every API call and page (see context.ts). Custom roles can combine any of these keys.

export const PERMISSIONS = [
  "dashboard.view",
  "patients.read", "patients.write", "patients.delete", "patients.export",
  "appointments.read", "appointments.write",
  "exams.read", "exams.write", "exams.finalize", "templates.manage",
  "prescriptions.read", "prescriptions.write", "prescriptions.finalize",
  "lab.read", "lab.order", "lab.results", "lab.verify", "lab.catalog",
  "documents.issue",
  "finance.read", "finance.invoice", "finance.payment", "finance.refund", "finance.cash", "finance.expenses",
  "reports.view",
  "admin.users", "admin.roles", "admin.settings", "admin.departments", "admin.services", "admin.doctemplates",
  "audit.read", "backup.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL = [...PERMISSIONS] as Permission[];

export const SYSTEM_ROLES: { key: string; nameSq: string; nameEn: string; permissions: Permission[] }[] = [
  { key: "SUPER_ADMIN", nameSq: "Super administrator", nameEn: "Super administrator", permissions: ALL },
  { key: "CLINIC_ADMIN", nameSq: "Administrator i klinikës", nameEn: "Clinic administrator", permissions: ALL },
  {
    key: "DOCTOR", nameSq: "Mjek", nameEn: "Doctor",
    permissions: ["dashboard.view", "patients.read", "patients.write", "patients.export", "appointments.read", "appointments.write",
      "exams.read", "exams.write", "exams.finalize", "templates.manage", "prescriptions.read", "prescriptions.write",
      "prescriptions.finalize", "lab.read", "lab.order", "documents.issue", "reports.view", "finance.read"],
  },
  {
    key: "NURSE", nameSq: "Infermier/e", nameEn: "Nurse",
    permissions: ["dashboard.view", "patients.read", "patients.write", "appointments.read", "appointments.write",
      "exams.read", "exams.write", "prescriptions.read", "lab.read", "lab.order"],
  },
  {
    key: "RECEPTIONIST", nameSq: "Recepsionist/e", nameEn: "Receptionist",
    permissions: ["dashboard.view", "patients.read", "patients.write", "appointments.read", "appointments.write",
      "finance.read", "finance.invoice", "finance.payment", "finance.cash"],
  },
  {
    key: "LAB_TECH", nameSq: "Teknik laboratori", nameEn: "Laboratory technician",
    permissions: ["dashboard.view", "patients.read", "lab.read", "lab.order", "lab.results", "lab.verify", "lab.catalog"],
  },
  {
    key: "ACCOUNTANT", nameSq: "Kontabilist/e", nameEn: "Accountant",
    permissions: ["dashboard.view", "patients.read", "finance.read", "finance.invoice", "finance.payment", "finance.refund",
      "finance.cash", "finance.expenses", "reports.view", "patients.export"],
  },
];

export function isPermission(p: string): p is Permission {
  return (PERMISSIONS as readonly string[]).includes(p);
}
