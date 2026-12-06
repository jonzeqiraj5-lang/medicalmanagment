import { hash, verify, type Algorithm } from "@node-rs/argon2";

// Argon2id with OWASP-recommended parameters (m = 19 MiB, t = 2, p = 1).
const OPTS = { algorithm: 2 as Algorithm /* Argon2id */, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (pw: string) => hash(pw, OPTS);

export async function verifyPassword(stored: string, pw: string): Promise<boolean> {
  try {
    return await verify(stored, pw);
  } catch {
    return false;
  }
}

/** Minimum policy: 10+ chars with letters and digits. Returns an i18n error key or null. */
export function passwordPolicyError(pw: string): string | null {
  if (pw.length < 10) return "auth.pwTooShort";
  if (!/[A-Za-zÇçËë]/.test(pw) || !/\d/.test(pw)) return "auth.pwWeak";
  return null;
}
