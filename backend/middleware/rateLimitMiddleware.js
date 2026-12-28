const rateLimit = require("express-rate-limit");
const isTestEnv = process.env.NODE_ENV === "test";

function rateLimitPayload(message) {
  return {
    success: false,
    code: "RATE_LIMIT_EXCEEDED",
    message
  };
}

function userOrIpKey(req) {
  if (req.user && req.user.id) {
    return `user:${req.user.id}`;
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function readLimitEnv(envName, fallback) {
  const raw = process.env[envName];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const authLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_AUTH_WINDOW_MS", 15 * 60 * 1000),
  max: readLimitEnv("RATE_LIMIT_AUTH_MAX", isTestEnv ? 1000 : 20), // Strict login/register/reset cap per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Too many authentication attempts. Please try again later.")
});

const publicGetLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_PUBLIC_GET_WINDOW_MS", 60 * 1000),
  // 300 req/min/IP supports shared NAT IPs (colleges, offices, mobile carriers) without blocking browsing
  max: readLimitEnv("RATE_LIMIT_PUBLIC_GET_MAX", 300),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Too many requests. Please slow down.")
});

const searchLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_SEARCH_WINDOW_MS", 60 * 1000),
  // Configurable per-minute cap for search/filter/nearby queries from shared IPs
  max: readLimitEnv("RATE_LIMIT_SEARCH_MAX", isTestEnv ? 1000 : 300),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Too many search requests. Please wait a minute before searching again.")
});

const writeLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_WRITE_WINDOW_MS", 15 * 60 * 1000),
  max: readLimitEnv("RATE_LIMIT_WRITE_MAX", 150),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Too many requests. Please slow down.")
});

const uploadLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_UPLOAD_WINDOW_MS", 15 * 60 * 1000),
  max: readLimitEnv("RATE_LIMIT_UPLOAD_MAX", 60),
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Upload limit exceeded. Please wait before uploading more images.")
});

const twoFactorLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_2FA_WINDOW_MS", 15 * 60 * 1000),
  max: readLimitEnv("RATE_LIMIT_2FA_MAX", isTestEnv ? 1000 : 20), // Strict 2FA verification cap per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Too many verification attempts. Please try again later.")
});

const mcpAiLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_MCP_WINDOW_MS", 60 * 1000),
  max: readLimitEnv("RATE_LIMIT_MCP_MAX", 20),
  keyGenerator: userOrIpKey,
  validate: false,
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Rate limit exceeded for MCP/AI tools (max 20 requests per minute). Please try again shortly.")
});

const feedbackLimiter = rateLimit({
  windowMs: readLimitEnv("RATE_LIMIT_FEEDBACK_WINDOW_MS", 15 * 60 * 1000),
  max: readLimitEnv("RATE_LIMIT_FEEDBACK_MAX", isTestEnv ? 200 : 15),
  keyGenerator: userOrIpKey,
  validate: false,
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitPayload("Too many feedback submissions. Please try again later.")
});

module.exports = {
  authLimiter,
  twoFactorLimiter,
  publicGetLimiter,
  searchLimiter,
  writeLimiter,
  uploadLimiter,
  mcpAiLimiter,
  feedbackLimiter,
  apiLimiter: writeLimiter
};
