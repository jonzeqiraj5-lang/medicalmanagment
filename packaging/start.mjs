// Starts Kujdesi from the dist folder: embedded PostgreSQL, migrations, first-run demo data and the
// Next.js production server (listening on this computer only). The interface opens in its own app
// window (Microsoft Edge or Google Chrome in app mode: no tabs, no address bar). Closing that window
// stops Kujdesi. Data (database, files, backups, keys) and kujdesi.log live in ../data.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));
// The launcher sets KUJDESI_DATA to %LOCALAPPDATA%Kujdesidata (outside OneDrive/sync folders).
const dataDir = process.env.KUJDESI_DATA || path.resolve(appDir, "..", "data");
const t0 = Date.now();
const node = process.execPath;
const log = (m) => console.log(`[Kujdesi ${new Date().toISOString()} +${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
fs.mkdirSync(path.join(dataDir, "storage"), { recursive: true });

// ---- App window -------------------------------------------------------------------------------
function findBrowser() {
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  return [
    path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
  ].find((p) => fs.existsSync(p));
}
function openWindow(target) {
  const browser = findBrowser();
  if (!browser) {
    log("Microsoft Edge / Google Chrome not found: opening the default browser instead.");
    spawn("cmd", ["/c", "start", "", target], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    return null;
  }
  return spawn(browser, [
    `--app=${target}`,
    `--user-data-dir=${path.join(dataDir, "window")}`,
    "--no-first-run", "--no-default-browser-check", "--disable-sync", "--disable-features=Translate",
    "--disable-background-mode", "--window-size=1400,900",
  ], { stdio: "ignore" });
}

// ---- Already running? Just open another window. ------------------------------------------------
const instanceFile = path.join(dataDir, "instance.json");
if (fs.existsSync(instanceFile)) {
  try {
    const { url } = JSON.parse(fs.readFileSync(instanceFile, "utf8"));
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) { log("Kujdesi is already running; opening a window."); openWindow(`${url}/dashboard`)?.unref(); process.exit(0); }
  } catch {}
}

// ---- Secrets (generated once per installation, never leave this machine) -----------------------
const secretsFile = path.join(dataDir, "secrets.json");
if (!fs.existsSync(secretsFile)) {
  const rnd = () => crypto.randomBytes(32).toString("base64");
  fs.writeFileSync(secretsFile, JSON.stringify({ encryptionKey: rnd(), hmacKey: rnd(), dbPassword: crypto.randomBytes(18).toString("hex") }, null, 2));
  log("Generated new encryption keys in data/secrets.json. Back up this file: without it encrypted data cannot be read.");
}
const secrets = JSON.parse(fs.readFileSync(secretsFile, "utf8"));

function freePort(start) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(freePort(start + 1)));
    srv.listen(start, "127.0.0.1", () => srv.close(() => resolve(start)));
  });
}
const webPort = await freePort(3000);
const url = `http://127.0.0.1:${webPort}`;

// ---- Loading screen, shown at once; it switches to the app when the server answers ------------
const splash = path.join(dataDir, "loading.html");
fs.writeFileSync(splash, `<!doctype html><html lang="sq"><head><meta charset="utf-8"><title>Kujdesi</title>
<style>html,body{height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;flex-direction:column;
font-family:Segoe UI,Arial,sans-serif;background:#f4f8f8;color:#1f3b3b}.logo{font-size:34px;font-weight:700;color:#139c96}
.sp{width:34px;height:34px;border:4px solid #cde9e7;border-top-color:#139c96;border-radius:50%;animation:r 1s linear infinite;margin:22px}
@keyframes r{to{transform:rotate(360deg)}}p{margin:4px;color:#5b7272}</style></head><body>
<div class="logo">Kujdesi</div><div class="sp"></div><p>Duke u hapur…</p><p>Starting…</p>
<script>setInterval(function(){var i=new Image();i.onload=function(){location.replace(${JSON.stringify(url + "/login")})};
i.src=${JSON.stringify(url + "/favicon.svg?t=")}+Date.now()},1000)</script></body></html>`);

let stopping = false;
let server;
let pg;
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  log("Stopping...");
  try { fs.rmSync(instanceFile, { force: true }); } catch {}
  try { server?.kill(); } catch {}
  try { if (win && win.exitCode === null) win.kill(); } catch {}
  try { await pg?.stop(); } catch {}
  process.exit(code);
}
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(sig, () => shutdown(0));

let win;
log("Starting.");
win = openWindow(pathToFileURL(splash).href);
// The browser can hand the window over to another of its processes, so the spawned process exiting
// does not mean the window closed. While the browser runs it holds <profile>/lockfile open exclusively.
if (win) {
  const lockFile = path.join(dataDir, "window", "lockfile");
  let seen = false;
  const started = Date.now();
  const timer = setInterval(() => {
    let locked = false;
    try { fs.closeSync(fs.openSync(lockFile, "r+")); } catch (e) { locked = e.code === "EBUSY" || e.code === "EPERM"; }
    if (locked) seen = true;
    else if (seen || Date.now() - started > 60000) { clearInterval(timer); log("App window closed."); shutdown(0); }
  }, 1500);
}

// ---- Database ---------------------------------------------------------------------------------
const { default: EmbeddedPostgres } = await import("embedded-postgres");
const pgDir = path.join(dataDir, "pg");
const fresh = !fs.existsSync(path.join(pgDir, "PG_VERSION"));
const pgPort = await freePort(5434);
pg = new EmbeddedPostgres({
  databaseDir: pgDir, user: "kujdesi", password: secrets.dbPassword, port: pgPort, persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: (m) => console.log(String(m).trimEnd()), onError: (e) => console.error(String(e).trimEnd()),
});
// After a crash or forced shutdown, orphaned postgres.exe processes of THIS installation can keep the
// data directory busy. Stop only processes whose executable lies inside this app folder.
const pgBin = path.join(appDir, "node_modules", "@embedded-postgres").toLowerCase();
const orphans = spawnSync("powershell.exe", ["-NoProfile", "-Command",
  "Get-CimInstance Win32_Process -Filter \"Name='postgres.exe'\" | ForEach-Object { \"$($_.ProcessId)|$($_.CommandLine)\" }"],
  { encoding: "utf8", windowsHide: true }).stdout || "";
for (const line of orphans.split(String.fromCharCode(10))) {
  const [pid, exe] = line.trim().split("|");
  if (pid && exe && path.normalize(exe.replace(/^"/, "")).toLowerCase().startsWith(pgBin)) {
    log(`Stopping leftover database process ${pid}`);
    spawnSync("taskkill", ["/PID", pid, "/F"], { windowsHide: true });
  }
}
try { fs.rmSync(path.join(pgDir, "postmaster.pid"), { force: true }); } catch {}
try {
  if (fresh) { log("First start: creating the database..."); await pg.initialise(); }
  await pg.start();
  if (fresh) await pg.createDatabase("kujdesi");
} catch (e) {
  console.error(e);
  log("The database could not start.");
  await shutdown(1);
}
log(`Database ready on 127.0.0.1:${pgPort}`);

const env = {
  ...process.env,
  DATABASE_URL: `postgresql://kujdesi:${secrets.dbPassword}@127.0.0.1:${pgPort}/kujdesi?schema=public`,
  APP_ENCRYPTION_KEY: secrets.encryptionKey,
  APP_HMAC_KEY: secrets.hmacKey,
  STORAGE_DIR: path.join(dataDir, "storage"),
  SMS_PROVIDER: "log",
  TZ: "Europe/Belgrade",
  NEXT_DIST_DIR: ".next-build",
  NEXT_TELEMETRY_DISABLED: "1",
  PRISMA_HIDE_UPDATE_MESSAGE: "1",
};
const run = (args) => spawnSync(node, args, { cwd: appDir, env, stdio: "inherit", windowsHide: true }).status;

log("Applying database migrations...");
if (run([path.join(appDir, "node_modules", "prisma", "build", "index.js"), "migrate", "deploy"]) !== 0) {
  log("Migrations failed.");
  await shutdown(1);
}
const seededMarker = path.join(dataDir, ".demo-seeded");
if (!stopping && !fs.existsSync(seededMarker)) {
  log("Loading the fictional demo clinic (first start only)...");
  if (run([path.join(appDir, "node_modules", "tsx", "dist", "cli.mjs"), "prisma/seed.ts"]) === 0) fs.writeFileSync(seededMarker, new Date().toISOString());
  else log("Demo data was not loaded (the database may already contain a clinic). Continuing.");
}

// ---- Web server -------------------------------------------------------------------------------
if (!stopping) {
  server = spawn(node, [path.join(appDir, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(webPort), "-H", "127.0.0.1"],
    { cwd: appDir, env: { ...env, NODE_ENV: "production" }, stdio: "inherit", windowsHide: true });
  server.on("exit", (code) => { if (!stopping) { log(`Web server stopped (code ${code}).`); shutdown(code || 1); } });
  fs.writeFileSync(instanceFile, JSON.stringify({ url, pid: process.pid }));
  log(`Kujdesi is running at ${url}`);
}
