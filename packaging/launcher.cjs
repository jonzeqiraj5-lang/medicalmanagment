// Kujdesi.exe entry point (Node single executable, Windows GUI subsystem: no console window).
// Kujdesi runs from %LOCALAPPDATA%\Kujdesi, never from the folder the exe sits in, because that folder
// may be synced (OneDrive, Dropbox...), which makes a database and 15k+ program files very slow.
//   app\  copy of dist\app, refreshed when dist\app\build-id.txt changes
//   data\ database, files, backups, keys, kujdesi.log
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const base = path.dirname(process.execPath);
const srcApp = path.join(base, "app");
// KUJDESI_HOME overrides the install folder (used for testing).
const home = process.env.KUJDESI_HOME || path.join(process.env.LOCALAPPDATA || path.join(require("node:os").homedir(), "AppData", "Local"), "Kujdesi");
const appDir = path.join(home, "app");
const dataDir = path.join(home, "data");
const logFile = path.join(dataDir, "kujdesi.log");

function message(text) {
  const ps = "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show($env:KUJDESI_MSG, 'Kujdesi') | Out-Null";
  spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps],
    { env: { ...process.env, KUJDESI_MSG: text }, windowsHide: true, stdio: "ignore" }).on("exit", () => process.exit(1));
}
const read = (p) => { try { return fs.readFileSync(p, "utf8").trim(); } catch { return null; } };
const findBrowser = () => [
  path.join(process.env["ProgramFiles(x86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe"),
  path.join(process.env.ProgramFiles || "", "Microsoft", "Edge", "Application", "msedge.exe"),
  path.join(process.env.ProgramFiles || "", "Google", "Chrome", "Application", "chrome.exe"),
].find((p) => fs.existsSync(p));

function main() {
  fs.mkdirSync(dataDir, { recursive: true });
  // One-time move of data created by earlier versions next to the exe.
  const oldData = path.join(base, "data");
  if (fs.existsSync(path.join(oldData, "secrets.json")) && !fs.existsSync(path.join(dataDir, "secrets.json"))) {
    for (const name of fs.readdirSync(oldData)) {
      if (name === "window" || name === "loading.html" || name === "instance.json") continue;
      fs.cpSync(path.join(oldData, name), path.join(dataDir, name), { recursive: true });
    }
    fs.renameSync(oldData, oldData + "-moved-to-localappdata");
  }
  try { if (fs.statSync(logFile).size > 5 * 1024 * 1024) fs.renameSync(logFile, logFile + ".old"); } catch {}
  const out = fs.openSync(logFile, "a");
  const say = (m) => fs.writeSync(out, `[Kujdesi launcher ${new Date().toISOString()}] ${m}\n`);

  const wanted = read(path.join(srcApp, "build-id.txt"));
  if (!wanted && !fs.existsSync(path.join(appDir, "start.mjs"))) {
    return message("The 'app' folder is missing next to Kujdesi.exe.\nKeep Kujdesi.exe inside its dist folder, together with 'app'.");
  }
  // Never replace program files under a running Kujdesi; the update is installed at the next start.
  let running = false;
  try { process.kill(JSON.parse(read(path.join(dataDir, "instance.json"))).pid, 0); running = true; } catch {}
  const nextId = path.join(".next-build", "BUILD_ID");
  const upToDate = read(path.join(appDir, "build-id.txt")) === wanted && read(path.join(appDir, nextId)) === read(path.join(srcApp, nextId));
  if (!running && wanted && !upToDate) {
    say(`Installing build ${wanted} to ${appDir}`);
    // Small "installing" window with its own browser profile (closed before the app window opens).
    const page = path.join(home, "installing.html");
    fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Kujdesi</title><body style="margin:0;height:100vh;display:flex;
align-items:center;justify-content:center;flex-direction:column;font-family:Segoe UI,Arial;background:#f4f8f8;color:#5b7272">
<div style="font-size:32px;font-weight:700;color:#139c96">Kujdesi</div><p>Duke u instaluar (vetëm herën e parë)…</p><p>Installing (first start only)…</p>`);
    const browser = findBrowser();
    const splash = browser ? spawn(browser, [`--app=${require("node:url").pathToFileURL(page).href}`,
      `--user-data-dir=${path.join(home, "installer-window")}`, "--no-first-run", "--window-size=520,320"], { stdio: "ignore" }) : null;
    fs.rmSync(path.join(appDir, "build-id.txt"), { force: true });
    const r = spawnSync("robocopy", [srcApp, appDir, "/MIR", "/MT:16", "/R:2", "/W:1", "/NFL", "/NDL", "/NP", "/XF", "build-id.txt"],
      { stdio: ["ignore", out, out], windowsHide: true });
    if (r.status === null || r.status >= 8) {
      if (splash) spawnSync("taskkill", ["/PID", String(splash.pid), "/T", "/F"], { windowsHide: true });
      return message("Kujdesi could not be installed to " + appDir + ".\nDetails: " + logFile);
    }
    fs.copyFileSync(path.join(srcApp, "build-id.txt"), path.join(appDir, "build-id.txt"));
    if (splash) spawnSync("taskkill", ["/PID", String(splash.pid), "/T", "/F"], { windowsHide: true });
    say("Installed.");
  }

  const child = spawn(path.join(appDir, "runtime", "node.exe"), [path.join(appDir, "start.mjs")],
    { cwd: appDir, env: { ...process.env, KUJDESI_DATA: dataDir }, stdio: ["ignore", out, out], windowsHide: true });
  child.on("error", (e) => message("Kujdesi could not start: " + e.message));
  child.on("exit", (code) => {
    if (code) {
      spawn("notepad.exe", [logFile], { detached: true, stdio: "ignore" }).unref();
      message("Kujdesi stopped because of an error.\nDetails: " + logFile);
    } else process.exit(0);
  });
}
try { main(); } catch (e) { message("Kujdesi could not start: " + (e && e.message)); }
