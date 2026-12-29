const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { buildDbSecurityOptions } = require("./dbSsl");

// Load backend/.env explicitly (works whether Node starts in repo root on cPanel or in backend/),
// then fall back to repo root .env without overwriting already-set environment variables.
const backendRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(backendRoot, "..");
for (const envCandidate of [path.join(backendRoot, ".env"), path.join(repoRoot, ".env")]) {
  if (fs.existsSync(envCandidate)) {
    dotenv.config({ path: envCandidate });
  }
}

const isProduction = process.env.NODE_ENV === "production";

const required = [
  "DB_HOST",
  "DB_USER",
  "DB_NAME",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET"
];

if (isProduction) {
  required.push("DB_PASSWORD");
}

const KNOWN_DEFAULT_EXACT = [
  "secret",
  "default",
  "change_me",
  "changeme",
  "password",
  "password123",
  "admin",
  "admin123",
  "12345678",
  "123456789",
  "your_secure_db_password"
];

const KNOWN_DEFAULT_PATTERNS = [
  "replace_me",
  "replace_with",
  "change_me",
  "your_secure_db_password",
  "replace_with_a_long_random",
  "placeholder",
  "example_secret"
];

function isKnownDefault(val) {
  if (!val || typeof val !== "string") return true;
  const lower = val.trim().toLowerCase();
  if (lower.length < 8) return true;
  if (/^dev([_-]|$)/i.test(lower)) return true; // rejects "dev", "dev_...", "dev-..."
  if (/^(.)\1+$/.test(lower)) return true; // all repeating characters
  if (/^(12345678|abcdefgh|qwertyuiop)/i.test(lower)) return true; // common keyboard sequence
  if (KNOWN_DEFAULT_EXACT.includes(lower)) return true;
  return KNOWN_DEFAULT_PATTERNS.some(d => lower.includes(d));
}

if (!isProduction) {
  process.env.DB_HOST = process.env.DB_HOST || "localhost";
  process.env.DB_USER = process.env.DB_USER || "root";
  process.env.DB_NAME = process.env.DB_NAME || "bylot";
  process.env.DB_PASSWORD = process.env.DB_PASSWORD || "";
  process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_jwt_access_secret_min_32_characters_long_entropy_ok";
  process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "dev_jwt_refresh_secret_min_32_characters_long_entropy_ok";
}

if (!process.env.JWT_ACCESS_SECRET && process.env.JWT_SECRET) {
  process.env.JWT_ACCESS_SECRET = process.env.JWT_SECRET;
}

for (const key of required) {
  if (!process.env[key] || process.env[key].trim() === "") {
    throw new Error(`[FATAL] Missing required environment variable: ${key}`);
  }
}

if (isProduction) {
  const accessSec = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || "";
  const refreshSec = process.env.JWT_REFRESH_SECRET || "";
  const dbPass = process.env.DB_PASSWORD || "";
  const encKey = process.env.ENCRYPTION_KEY || "";
  const reportEncKey = process.env.REPORT_ENCRYPTION_KEY || encKey;
  const mcpAuthKey = process.env.MCP_AUTH_KEY || "";

  if (accessSec.length < 32 || isKnownDefault(accessSec)) {
    throw new Error("[FATAL] JWT_SECRET must be at least 32 characters and not a known default");
  }
  if (refreshSec.length < 32 || isKnownDefault(refreshSec)) {
    throw new Error("[FATAL] JWT_REFRESH_SECRET is missing, shorter than 32 characters, or equal to a known default");
  }
  if (accessSec === refreshSec) {
    throw new Error("[FATAL] JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must not be identical");
  }
  if (isKnownDefault(dbPass)) {
    throw new Error("[FATAL] DB_PASSWORD is using an insecure or known default password");
  }
  if (encKey && (encKey.length < 32 || isKnownDefault(encKey))) {
    throw new Error("[FATAL] ENCRYPTION_KEY must be at least 32 characters and not a placeholder/dev default");
  }
  if (!reportEncKey || reportEncKey.length < 32 || isKnownDefault(reportEncKey)) {
    throw new Error("[FATAL] REPORT_ENCRYPTION_KEY is required in production, must be at least 32 characters, and not a known default");
  }
  if (mcpAuthKey && (mcpAuthKey.length < 32 || isKnownDefault(mcpAuthKey))) {
    throw new Error("[FATAL] MCP_AUTH_KEY must be at least 32 characters and not a placeholder/dev default");
  }
  const skipSmtpCheck = String(process.env.SKIP_SMTP_CHECK || "").trim().toLowerCase() === "true";
  if (!skipSmtpCheck && (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS)) {
    throw new Error("[FATAL] SMTP configuration is required in production (SMTP_HOST, SMTP_USER, SMTP_PASS must be set). Set SKIP_SMTP_CHECK=true in .env if testing or hosting without mail service.");
  }
}

const rawCors = [
  ...(process.env.CORS_ORIGINS || "").split(",").map((o) => o.trim()),
  ...(process.env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()),
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.trim()] : [])
].filter(Boolean);

// Unique origins
let corsOrigins = Array.from(new Set(rawCors));
if (isProduction) {
  // Disallow localhost and private IP addresses in production CORS
  corsOrigins = corsOrigins.filter(o => !/^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(o));
  if (corsOrigins.length === 0) {
    throw new Error("[FATAL] CORS_ORIGINS is empty in production. Production must fail closed.");
  }
}

const rawGoogleClientIds = [
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_WEB_CLIENT_ID,
  process.env.GOOGLE_ANDROID_CLIENT_ID,
  ...(process.env.GOOGLE_CLIENT_IDS || "").split(",")
]
  .map((id) => (typeof id === "string" ? id.trim() : ""))
  .filter(Boolean);
const googleClientIds = Array.from(new Set(rawGoogleClientIds));
const googleClientId = (process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_WEB_CLIENT_ID || googleClientIds[0] || "").trim();

const rawPort = process.env.PORT !== undefined ? String(process.env.PORT).trim() : "";
const resolvedPort = rawPort && !/^\d+$/.test(rawPort) ? rawPort : Number(rawPort || 5000);
const rawUploadDir = (process.env.UPLOAD_DIR || "").trim() || "uploads";
const resolvedUploadDir = path.isAbsolute(rawUploadDir)
  ? rawUploadDir
  : (process.cwd() !== backendRoot ? path.join(backendRoot, rawUploadDir) : rawUploadDir);

module.exports = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: resolvedPort,
  // Count proxies in front of Node: 0 = direct, 1 = single Nginx, 2 = Cloudflare + Nginx
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS !== undefined ? process.env.TRUST_PROXY_HOPS : 1),
  cookieSameSite: (process.env.COOKIE_SAMESITE || "strict").toLowerCase(),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  apiBaseUrl: (process.env.API_BASE_URL || `http://localhost:${typeof resolvedPort === "number" ? resolvedPort : 5000}`).replace(/\/+$/, ""),
  frontendUrl: (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, ""),
  appUrl: (process.env.APP_URL || `http://localhost:${typeof resolvedPort === "number" ? resolvedPort : 5000}`).replace(/\/+$/, ""),
  siteUrl: (process.env.SITE_URL || "https://bylot.in").replace(/\/+$/, ""),
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    ...buildDbSecurityOptions(process.env.DB_HOST, isProduction)
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d"
  },
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS || 12),
  googleClientId,
  googleClientIds,
  corsOrigins,
  uploadDir: resolvedUploadDir,
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 5),
  mail: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || "Bylot <no-reply@bylot.in>"
  },
  adminEmail: process.env.ADMIN_EMAIL || "",
  reportPeriodDays: Number(process.env.REPORT_PERIOD_DAYS || 30),
  archiveRetentionDays: Number(process.env.ARCHIVE_RETENTION_DAYS || 365),
  encryptionKey: process.env.ENCRYPTION_KEY || process.env.REPORT_ENCRYPTION_KEY || "",
  reportEncryptionKey: process.env.REPORT_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY || ""
};
