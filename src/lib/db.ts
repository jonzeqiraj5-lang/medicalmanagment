import { PrismaClient } from "@prisma/client";

// All server-side date arithmetic happens in the clinic time zone (Kosovo: Europe/Belgrade).
process.env.TZ = process.env.TZ || "Europe/Belgrade";

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient({ log: ["error"] });
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
