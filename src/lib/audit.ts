import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Ctx } from "@/lib/auth/context";

type AuditInput = {
  action: string;
  entity: string;
  entityId?: string | null;
  patientId?: string | null;
  details?: Record<string, unknown>;
};

/** Append-only audit trail (who, what, when, from where). Also used for medical-record access history. */
export async function audit(ctx: Pick<Ctx, "clinicId" | "userId" | "ip"> | null, a: AuditInput) {
  await prisma.auditLog.create({
    data: {
      clinicId: ctx?.clinicId || null,
      userId: ctx?.userId ?? null,
      ip: ctx?.ip ?? null,
      action: a.action,
      entity: a.entity,
      entityId: a.entityId ?? null,
      patientId: a.patientId ?? null,
      details: (a.details ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

/** Stores before/after snapshots for medical-record modification history. */
export async function revision(ctx: Pick<Ctx, "clinicId" | "userId">, entity: string, entityId: string, before: unknown, after: unknown, patientId?: string | null) {
  const clean = (v: unknown) => (v == null ? Prisma.JsonNull : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue));
  await prisma.recordRevision.create({
    data: { clinicId: ctx.clinicId, userId: ctx.userId, entity, entityId, patientId: patientId ?? null, before: clean(before), after: clean(after) },
  });
}
