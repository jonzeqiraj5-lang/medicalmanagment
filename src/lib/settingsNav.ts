import type { Permission } from "@/lib/auth/permissions";

export const SETTINGS_NAV: { href: string; key: string; perm: Permission | "super" }[] = [
  { href: "/settings/clinic", key: "settings.clinic", perm: "admin.settings" },
  { href: "/settings/departments", key: "settings.departments", perm: "admin.departments" },
  { href: "/settings/services", key: "settings.services", perm: "admin.services" },
  { href: "/settings/users", key: "settings.users", perm: "admin.users" },
  { href: "/settings/roles", key: "settings.roles", perm: "admin.roles" },
  { href: "/settings/templates", key: "settings.templates", perm: "templates.manage" },
  { href: "/settings/documents", key: "settings.docTemplates", perm: "admin.doctemplates" },
  { href: "/settings/medications", key: "settings.medications", perm: "admin.settings" },
  { href: "/laboratory/catalog", key: "settings.labTests", perm: "lab.catalog" },
  { href: "/settings/audit", key: "settings.audit", perm: "audit.read" },
  { href: "/settings/backups", key: "settings.backups", perm: "admin.settings" },
];
