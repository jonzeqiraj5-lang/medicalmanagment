import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { PrismaClient } from "@prisma/client";
import { encryptBuffer, decryptBuffer, sha256 } from "@/lib/crypto";

// Logical, encrypted database backups (whole database, every table) without external tools.
// Format: gzip(JSON { version, createdAt, tables: { Name: rows[] } }) encrypted with AES-256-GCM
// using APP_ENCRYPTION_KEY. Keep that key safe and separate: without it a backup cannot be restored.

export const backupDir = () => path.resolve(process.env.STORAGE_DIR || "./storage", "backups");

async function tables(db: PrismaClient): Promise<string[]> {
  const rows = await db.$queryRaw<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'`;
  return rows.map((r) => r.table_name);
}

/** Tables ordered so that referenced tables come before the tables referencing them. */
async function insertOrder(db: PrismaClient, names: string[]): Promise<string[]> {
  const fks = await db.$queryRaw<{ child: string; parent: string }[]>`
    SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'`;
  const strip = (s: string) => s.replace(/^"|"$/g, "").replace(/^public\./, "").replace(/^"|"$/g, "");
  const deps = new Map(names.map((n) => [n, new Set<string>()]));
  for (const f of fks) { const c = strip(f.child), p = strip(f.parent); if (c !== p && deps.has(c) && deps.has(p)) deps.get(c)!.add(p); }
  const out: string[] = [], seen = new Set<string>();
  const visit = (n: string, stack: Set<string>) => {
    if (seen.has(n) || stack.has(n)) return;
    stack.add(n);
    for (const p of deps.get(n) ?? []) visit(p, stack);
    seen.add(n); out.push(n);
  };
  names.forEach((n) => visit(n, new Set()));
  return out;
}

export async function createBackup(db: PrismaClient) {
  const data: Record<string, unknown[]> = {};
  for (const t of await tables(db)) {
    data[t] = (await db.$queryRawUnsafe<{ r: unknown }[]>(`SELECT row_to_json(x) AS r FROM "${t.replace(/"/g, "")}" x`)).map((r) => r.r);
  }
  const plain = zlib.gzipSync(Buffer.from(JSON.stringify({ version: 1, createdAt: new Date().toISOString(), tables: data })));
  const enc = encryptBuffer(plain);
  await fs.mkdir(backupDir(), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `backup-${stamp}.kjbak`;
  await fs.writeFile(path.join(backupDir(), fileName), enc, { mode: 0o600 });
  return { fileName, sizeBytes: enc.length, sha256: sha256(enc), rows: Object.values(data).reduce((a, r) => a + r.length, 0) };
}

export function readBackup(buf: Buffer): { version: number; createdAt: string; tables: Record<string, unknown[]> } {
  return JSON.parse(zlib.gunzipSync(decryptBuffer(buf)).toString("utf8"));
}

/** Replaces the whole database content with a backup. Runs in one transaction (all or nothing). */
export async function restoreBackup(db: PrismaClient, buf: Buffer) {
  const snap = readBackup(buf);
  const names = await tables(db);
  const order = await insertOrder(db, names);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`TRUNCATE ${names.map((n) => `"${n}"`).join(", ")} CASCADE`);
    for (const t of order) {
      const rows = snap.tables[t];
      if (!rows?.length) continue;
      for (let i = 0; i < rows.length; i += 2000) {
        await tx.$executeRawUnsafe(`INSERT INTO "${t}" SELECT * FROM json_populate_recordset(NULL::"${t}", $1::json)`, JSON.stringify(rows.slice(i, i + 2000)));
      }
    }
  }, { timeout: 10 * 60_000, maxWait: 30_000 });
  return { tables: order.length, createdAt: snap.createdAt };
}
