import { z } from "zod";
import { prisma } from "@/lib/db";
import { route, body } from "@/lib/api";
import { money, day } from "@/lib/validators";
import { dec } from "@/lib/finance";
import { audit } from "@/lib/audit";

const schema = z.object({
  category: z.enum(["SUPPLIES", "RENT", "UTILITIES", "SALARIES", "EQUIPMENT", "MAINTENANCE", "OTHER"]),
  description: z.string().trim().min(1).max(200), supplier: z.string().trim().max(120).optional().nullable(),
  amount: money, method: z.enum(["CARD", "BANK_TRANSFER", "CASH"]), spentAt: day,
});

/** Non-register expenses (bank/card, or cash paid outside the daily register). */
export const POST = route(["finance.expenses"], async (req, ctx) => {
  const d = await body(req, schema);
  const e = await prisma.expense.create({ data: { clinicId: ctx.clinicId, category: d.category, description: d.description, supplier: d.supplier || null, amount: dec(d.amount), method: d.method, spentAt: new Date(d.spentAt + "T12:00:00"), createdById: ctx.userId } });
  await audit(ctx, { action: "CREATE", entity: "Expense", entityId: e.id, details: { amount: d.amount } });
  return { id: e.id };
});
