import { prisma } from "@/lib/db";

const WINDOW_MS = 15 * 60_000;
export const MAX_PER_USER = 5;
export const MAX_PER_IP = 20;

export async function recordAttempt(keys: string[], success: boolean) {
  await prisma.loginAttempt.createMany({ data: keys.map((key) => ({ key, success })) });
}

export async function failuresSince(key: string): Promise<number> {
  return prisma.loginAttempt.count({ where: { key, success: false, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } } });
}

/** True when the IP or the username exceeded the failure budget within the window. */
export async function isRateLimited(ip: string, username: string): Promise<boolean> {
  const [byIp, byUser] = await Promise.all([failuresSince(`ip:${ip}`), failuresSince(`user:${username.toLowerCase()}`)]);
  return byIp >= MAX_PER_IP || byUser >= MAX_PER_USER;
}

export const LOCK_MINUTES = 15;

/**
 * TOTP replay protection: a code may be used once. Valid codes live ±1 step (≈90 s), so a code seen
 * for this user within the last 2 minutes is rejected. Returns false if the code was already used.
 */
export async function consumeTotp(userId: string, code: string): Promise<boolean> {
  const key = `totp-used:${userId}:${code}`;
  const seen = await prisma.loginAttempt.count({ where: { key, createdAt: { gte: new Date(Date.now() - 120_000) } } });
  if (seen) return false;
  await prisma.loginAttempt.create({ data: { key, success: true } });
  return true;
}
