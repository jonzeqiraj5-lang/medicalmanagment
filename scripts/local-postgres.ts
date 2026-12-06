// Starts a local PostgreSQL 17 server (embedded binaries) for development when Docker/PostgreSQL
// are not installed. Data lives in ./.data/pg. Keep this process running while using the app.
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(".data/pg");
const fresh = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "kujdesi",
  password: "kujdesi_dev",
  port: 5433,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

async function main() {
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase("kujdesi");
  console.log("PostgreSQL ready on localhost:5433 (db=kujdesi)");
  const stop = async () => { await pg.stop(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  setInterval(() => {}, 1 << 30);
}
main().catch((e) => { console.error(e); process.exit(1); });
