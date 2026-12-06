// Creates an encrypted logical backup of the whole database in $STORAGE_DIR/backups.
// Usage: npm run backup
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { createBackup, backupDir } from "../src/lib/backup";

const db = new PrismaClient();
createBackup(db)
  .then(async (r) => {
    await db.backupRecord.create({ data: { fileName: r.fileName, sizeBytes: r.sizeBytes, sha256: r.sha256 } });
    console.log(`Backup written: ${backupDir()}/${r.fileName} (${r.sizeBytes} bytes, ${r.rows} rows, sha256 ${r.sha256})`);
  })
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
