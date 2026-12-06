import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { encryptBuffer, decryptBuffer, sha256 } from "@/lib/crypto";
import { HttpError } from "@/lib/auth/context";

// Secure uploads: size limit, content sniffing by magic bytes (the client-declared type is ignored),
// random server-side names, AES-256-GCM encryption on disk, never served from /public.

export const MAX_UPLOAD = 10 * 1024 * 1024;
const root = () => path.resolve(process.env.STORAGE_DIR || "./storage", "uploads");

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: "application/pdf", ext: "pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/webp", ext: "webp", test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
];

export function sniff(buf: Buffer, imagesOnly = false) {
  const s = SIGNATURES.find((x) => x.test(buf) && (!imagesOnly || x.mime.startsWith("image/")));
  if (!s) throw new HttpError(415, "documents.fileType");
  return s;
}

export async function readUpload(file: File | null, imagesOnly = false) {
  if (!file || typeof file === "string") throw new HttpError(400, "validation");
  if (file.size > MAX_UPLOAD) throw new HttpError(413, "documents.fileTooLarge");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf, imagesOnly);
  const safeName = (file.name || `file.${type.ext}`).replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  return { buf, type, safeName };
}

export async function saveEncrypted(clinicId: string, buf: Buffer) {
  const dir = path.join(root(), clinicId);
  await fs.mkdir(dir, { recursive: true });
  const key = `${clinicId}/${crypto.randomUUID()}.bin`;
  await fs.writeFile(path.join(root(), key), encryptBuffer(buf), { mode: 0o600 });
  return { key, sha256: sha256(buf) };
}

export async function loadDecrypted(key: string): Promise<Buffer> {
  const full = path.resolve(root(), key);
  if (!full.startsWith(root())) throw new HttpError(400, "invalid_path");
  return decryptBuffer(await fs.readFile(full));
}

export async function removeFile(key: string) {
  const full = path.resolve(root(), key);
  if (full.startsWith(root())) await fs.rm(full, { force: true });
}
