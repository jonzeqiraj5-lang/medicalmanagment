import crypto from "node:crypto";

// Application-level encryption at rest (AES-256-GCM) for the most sensitive identifiers and files.
// Keys come from the environment and must be 32 random bytes (base64). Never commit real keys.

function key(name: "APP_ENCRYPTION_KEY" | "APP_HMAC_KEY"): Buffer {
  const raw = process.env[name];
  if (!raw) throw new Error(`${name} is not configured`);
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error(`${name} must be 32 bytes (base64)`);
  return buf;
}

/** Encrypts UTF-8 text → "v1:<iv>:<tag>:<ciphertext>" (base64 parts). */
export function encryptText(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key("APP_ENCRYPTION_KEY"), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

export function decryptText(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const [v, iv, tag, ct] = payload.split(":");
  if (v !== "v1") throw new Error("Unknown ciphertext version");
  const d = crypto.createDecipheriv("aes-256-gcm", key("APP_ENCRYPTION_KEY"), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
}

/** Encrypts a binary buffer: [12-byte IV][16-byte tag][ciphertext]. */
export function encryptBuffer(data: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key("APP_ENCRYPTION_KEY"), iv);
  const ct = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}

export function decryptBuffer(blob: Buffer): Buffer {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const d = crypto.createDecipheriv("aes-256-gcm", key("APP_ENCRYPTION_KEY"), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

/** Deterministic keyed hash used as a blind index for exact-match search on encrypted values. */
export function blindIndex(value: string): string {
  return crypto.createHmac("sha256", key("APP_HMAC_KEY")).update(value.trim().toUpperCase()).digest("hex");
}

export const sha256 = (data: string | Buffer) => crypto.createHash("sha256").update(data).digest("hex");
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
