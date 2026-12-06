// Assembles dist/: Kujdesi.exe (launcher) + app/ (production build, dependencies, Node runtime).
// Usage: node packaging/build-dist.mjs [--skip-build | --launcher-only]
// Existing dist/data (database, files, keys) is kept.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const app = path.join(dist, "app");
const sh = (cmd, env = {}) => execSync(cmd, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });

const launcherOnly = process.argv.includes("--launcher-only");
if (!launcherOnly && !process.argv.includes("--skip-build")) {
  // Start clean: OneDrive can turn old build files into placeholders that make "next build" fail.
  fs.rmSync(path.join(root, ".next-build"), { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  sh("npx prisma generate");
  sh("npx next build", { NEXT_DIST_DIR: ".next-build", NEXT_TELEMETRY_DISABLED: "1" });
}

if (!launcherOnly) {
if (!fs.existsSync(path.join(root, ".next-build", "BUILD_ID"))) throw new Error(".next-build is incomplete (no BUILD_ID). Run without --skip-build.");
fs.rmSync(app, { recursive: true, force: true });
fs.rmSync(path.join(dist, "Kujdesi.exe"), { force: true });
fs.mkdirSync(path.join(app, "runtime"), { recursive: true });

// Build-time / test-only packages are not needed to run the app.
const devOnly = [".cache", "@next/swc-win32-x64-msvc", "typescript", "vitest", "@vitest", "vite", "rollup", "@rollup",
  "sharp", "@img", "@types", "tailwindcss"];
const skip = [path.join(root, ".next-build", "cache"), path.join(root, ".next-build", "standalone"),
  ...devOnly.map((p) => path.join(root, "node_modules", ...p.split("/")))];
const copy = (rel) => fs.cpSync(path.join(root, rel), path.join(app, rel), {
  recursive: true, filter: (src) => !skip.some((s) => src === s || src.startsWith(s + path.sep)),
});
for (const rel of [".next-build", "node_modules", "prisma", "src", "public", "package.json", "next.config.mjs", "tsconfig.json"]) {
  console.log("copy " + rel);
  copy(rel);
}
}
fs.copyFileSync(path.join(root, "packaging", "start.mjs"), path.join(app, "start.mjs"));
fs.copyFileSync(process.execPath, path.join(app, "runtime", "node.exe"));
fs.copyFileSync(path.join(root, "README.md"), path.join(dist, "README.md"));
// The launcher reinstalls the app into %LOCALAPPDATA%Kujdesiapp whenever this id changes.
fs.writeFileSync(path.join(app, "build-id.txt"), new Date().toISOString().replace(/[:.]/g, "-"));

execSync("node --build-sea sea-config.json", { cwd: path.join(root, "packaging"), stdio: "inherit" });
// Mark the exe as a Windows GUI program (PE subsystem 2) so no console window appears.
const exe = path.join(dist, "Kujdesi.exe");
const buf = fs.readFileSync(exe);
const subsystemOffset = buf.readUInt32LE(0x3c) + 24 + 68;
if (buf.readUInt16LE(subsystemOffset) !== 3) throw new Error("Unexpected PE subsystem in Kujdesi.exe");
buf.writeUInt16LE(2, subsystemOffset);
fs.writeFileSync(exe, buf);
console.log("\nDone: " + path.join(dist, "Kujdesi.exe"));
