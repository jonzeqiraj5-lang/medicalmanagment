// Restores an encrypted backup, REPLACING ALL DATA in the database.
// Usage: npm run restore -- <path-to-backup.kjbak> --yes
// Requires the same APP_ENCRYPTION_KEY that created the backup. Stop the application first.
import "dotenv/config";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { restoreBackup, readBackup } from "../src/lib/backup";

async function main() {
  const file = process.argv[2];
  if (!file || !fs.existsSync(file)) throw new Error("Usage: npm run restore -- <backup.kjbak> --yes");
  const buf = fs.readFileSync(file);
  const snap = readBackup(buf); // validates key + integrity (GCM auth tag) before anything is touched
  const rows = Object.values(snap.tables).reduce((a, r) => a + r.length, 0);
  console.log(`Backup from ${snap.createdAt}: ${Object.keys(snap.tables).length} tables, ${rows} rows.`);
  if (!process.argv.includes("--yes")) { console.log("Dry run only. Re-run with --yes to replace ALL current data."); return; }
  const db = new PrismaClient();
  try { const r = await restoreBackup(db, buf); console.log(`Restored ${r.tables} tables.`); } finally { await db.$disconnect(); }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
