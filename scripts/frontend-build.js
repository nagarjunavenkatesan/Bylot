#!/usr/bin/env node
/**
 * Prebuilt React website for cPanel (shared hosting is often too small to run Vite).
 *
 *   node scripts/frontend-build.js build    Build bylot/ and save the result in frontend-build/ (commit it)
 *   node scripts/frontend-build.js check    Exit 0 if frontend-build/ matches the current source, 1 if outdated
 *   node scripts/frontend-build.js install  Copy frontend-build/ to bylot/dist, the folder Express serves
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const APP = path.join(ROOT, "bylot");
const DIST = path.join(APP, "dist");
const SAVED = path.join(ROOT, "frontend-build");
const HASH_FILE = path.join(SAVED, ".source-hash");
const SOURCES = ["index.html", "package.json", "package-lock.json", "vite.config.js", "public", "src"];

function listFiles(target) {
  if (!fs.statSync(target).isDirectory()) return [target];
  return fs.readdirSync(target).flatMap((name) => listFiles(path.join(target, name)));
}

function sourceHash() {
  const files = SOURCES.flatMap((name) => listFiles(path.join(APP, name)))
    .map((file) => path.relative(APP, file).replace(/\\/g, "/"))
    .filter((file) => !file.endsWith(".test.js"))
    .sort();
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    // Ignore CR bytes so Windows and Linux checkouts give the same hash
    const content = fs.readFileSync(path.join(APP, file)).filter((byte) => byte !== 13);
    hash.update(`${file}\0${content.length}\0`).update(content);
  }
  return hash.digest("hex");
}

function isCurrent() {
  return fs.existsSync(path.join(SAVED, "index.html"))
    && fs.existsSync(HASH_FILE)
    && fs.readFileSync(HASH_FILE, "utf8").trim() === sourceHash();
}

function replaceDir(from, to) {
  const next = `${to}.new`;
  fs.rmSync(next, { recursive: true, force: true });
  fs.cpSync(from, next, { recursive: true });
  fs.rmSync(to, { recursive: true, force: true });
  fs.renameSync(next, to);
}

function build() {
  const vite = path.join(APP, "node_modules", "vite", "bin", "vite.js");
  if (!fs.existsSync(vite)) {
    console.error("Vite is not installed. Run: npm --prefix bylot ci --include=dev");
    process.exit(1);
  }
  const result = spawnSync(process.execPath, [vite, "build"], {
    cwd: APP,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
      VITE_SITE_URL: process.env.VITE_SITE_URL || "https://bylot.in",
      // Same-domain API; the Google client ID is read from the server at runtime.
      // Set here so a developer's local bylot/.env never ends up in the committed build.
      VITE_API_BASE_URL: "",
      VITE_GOOGLE_CLIENT_ID: "",
      VITE_DEMO_MODE: "false"
    }
  });
  if (result.status !== 0) process.exit(result.status || 1);
  replaceDir(DIST, SAVED);
  fs.writeFileSync(HASH_FILE, `${sourceHash()}\n`);
  console.log("Saved website build to frontend-build/. Commit this folder with your changes.");
}

const command = process.argv[2];
if (command === "build") {
  build();
} else if (command === "check") {
  const current = isCurrent();
  console.log(current ? "frontend-build/ is up to date." : "frontend-build/ is missing or older than the bylot/ source.");
  process.exit(current ? 0 : 1);
} else if (command === "install") {
  replaceDir(SAVED, DIST);
  fs.rmSync(path.join(DIST, ".source-hash"), { force: true });
  console.log("Website build copied to bylot/dist.");
} else {
  console.error("Usage: node scripts/frontend-build.js build|check|install");
  process.exit(1);
}
