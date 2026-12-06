import { prisma } from "@/lib/db";
import { route, notFound } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { audit } from "@/lib/audit";

export const DELETE = route<{ id: string }>(["finance.expenses"], async (_req, ctx, { id }) => {
  const e = (await prisma.expense.findFirst({ where: { id, clinicId: ctx.clinicId } })) ?? notFound();
  if (e.cashSessionId) throw new HttpError(409, "finance.locked"); // register entries are corrected with a new entry
  await prisma.expense.delete({ where: { id } });
  await audit(ctx, { action: "DELETE", entity: "Expense", entityId: id, details: { amount: e.amount.toString(), description: e.description } });
  return { ok: true };
});
