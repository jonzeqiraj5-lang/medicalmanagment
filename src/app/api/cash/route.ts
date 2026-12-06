import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { money } from "@/lib/validators";
import { dec } from "@/lib/finance";
import { todayKey, requireOpenSession, sessionBalance } from "@/lib/cash";
import { audit } from "@/lib/audit";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), openingBalance: money }),
  z.object({ action: z.literal("close"), countedCash: money }),
  z.object({ action: z.literal("income"), description: z.string().trim().min(1).max(200), amount: money }),
  z.object({ action: z.literal("expense"), description: z.string().trim().min(1).max(200), amount: money, category: z.enum(["SUPPLIES", "RENT", "UTILITIES", "SALARIES", "EQUIPMENT", "MAINTENANCE", "OTHER"]).default("OTHER"), supplier: z.string().trim().max(120).optional() }),
]);

/** Daily cash register: open with a starting float, post income/expenses, close with a count. */
export const POST = route(["finance.cash"], async (req, ctx) => {
  const d = await body(req, schema);
  const amount = dec("amount" in d ? d.amount : d.action === "open" ? d.openingBalance : d.countedCash);
  if (amount.lt(0) || (d.action === "income" || d.action === "expense") && amount.lte(0)) throw new HttpError(400, "validation", { amount: ["positive"] });
  const out = await prisma.$transaction(async (tx) => {
    if (d.action === "open") {
      const exists = await tx.cashSession.findUnique({ where: { clinicId_date: { clinicId: ctx.clinicId, date: todayKey() } } });
      if (exists) throw new HttpError(409, "finance.cash.alreadyOpen");
      const s = await tx.cashSession.create({ data: { clinicId: ctx.clinicId, date: todayKey(), openingBalance: amount, openedById: ctx.userId } });
      await tx.cashEntry.create({ data: { cashSessionId: s.id, type: "OPENING", description: "Startimi i ditës", amount, createdById: ctx.userId } });
      return s.id;
    }
    const s = await requireOpenSession(tx, ctx.clinicId);
    if (d.action === "close") {
      const balance = (await sessionBalance(tx, s.id)) ?? dec(0);
      await tx.cashSession.update({ where: { id: s.id }, data: { status: "CLOSED", closingBalance: balance, countedCash: amount, closedById: ctx.userId, closedAt: new Date() } });
      return s.id;
    }
    if (d.action === "income") {
      await tx.cashEntry.create({ data: { cashSessionId: s.id, type: "INCOME", description: d.description, amount, createdById: ctx.userId } });
      return s.id;
    }
    if (!ctx.can("finance.expenses")) throw new HttpError(403, "forbidden");
    const e = await tx.expense.create({ data: { clinicId: ctx.clinicId, category: d.category, description: d.description, supplier: d.supplier || null, amount, method: "CASH", createdById: ctx.userId, cashSessionId: s.id } });
    await tx.cashEntry.create({ data: { cashSessionId: s.id, type: "EXPENSE", description: d.description, amount: amount.neg(), expenseId: e.id, createdById: ctx.userId } });
    return s.id;
  });
  await audit(ctx, { action: `CASH_${d.action.toUpperCase()}`, entity: "CashSession", entityId: out, details: { amount: amount.toString() } });
  return { ok: true };
});
