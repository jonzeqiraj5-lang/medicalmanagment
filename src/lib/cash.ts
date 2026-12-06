import type { Prisma } from "@prisma/client";
import { HttpError } from "@/lib/auth/context";
import { dateColumn, startOfDay } from "@/lib/dates";

type Tx = Prisma.TransactionClient;

/** Today's cash-register session (clinic-local date). */
export const todayKey = () => dateColumn(startOfDay(new Date()));

/** Cash movements must go through an open register for the current day. */
export async function requireOpenSession(tx: Tx, clinicId: string) {
  const s = await tx.cashSession.findUnique({ where: { clinicId_date: { clinicId, date: todayKey() } } });
  if (!s) throw new HttpError(409, "finance.cash.notOpen");
  if (s.status !== "OPEN") throw new HttpError(409, "finance.cash.closedMsg");
  return s;
}

/** Balance of a session = sum of signed entries (opening + income − expenses ± payments/refunds). */
export async function sessionBalance(tx: Tx, sessionId: string) {
  const r = await tx.cashEntry.aggregate({ where: { cashSessionId: sessionId }, _sum: { amount: true } });
  return r._sum.amount;
}
