const crypto = require("crypto");
const {
  publicGetLimiter,
  searchLimiter,
  writeLimiter
} = require("./rateLimitMiddleware");

const gatewayStats = {
  totalRequests: 0,
  rateLimited429: 0,
  serverErrors5xx: 0
};

function sanitizeRequestId(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Centralized API Gateway middleware.
 * Ensures every /api and /mcp request receives correlation IDs, response timing,
 * default private Cache-Control, and unified tiered rate limiting so no route can skip it.
 */
function apiGateway(req, res, next) {
  const startNs = process.hrtime.bigint();
  const requestId = sanitizeRequestId(req.headers["x-request-id"]) || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  // Fail-safe private Cache-Control default for API/MCP responses;
  // public read controllers explicitly override this header.
  res.setHeader("Cache-Control", "no-store");

  gatewayStats.totalRequests += 1;

  // Set X-Response-Time right before headers flush
  const origWriteHead = res.writeHead;
  res.writeHead = function wrappedWriteHead(...args) {
    if (!res.headersSent) {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      res.setHeader("X-Response-Time", `${durationMs.toFixed(2)}ms`);
    }
    return origWriteHead.apply(this, args);
  };

  res.on("finish", () => {
    if (res.statusCode === 429) gatewayStats.rateLimited429 += 1;
    if (res.statusCode >= 500) gatewayStats.serverErrors5xx += 1;
  });

  const fullPath = `${req.baseUrl || ""}${req.path || ""}`;

  // Tier 1: Public GET endpoints (generous limit + tighter search/geo limiter)
  if (req.method === "GET" || req.method === "HEAD") {
    return publicGetLimiter(req, res, (err) => {
      if (err) return next(err);
      if (
        fullPath.includes("/products/search") ||
        fullPath.includes("/products/filter") ||
        fullPath.includes("/products/nearby")
      ) {
        return searchLimiter(req, res, next);
      }
      return next();
    });
  }

  // Tier 2: All mutating API & MCP writes (per-user MCP 20/min limiter also runs post-auth in mcpRoutes)
  return writeLimiter(req, res, next);
}

function getGatewayStats() {
  return { ...gatewayStats };
}

module.exports = {
  apiGateway,
  getGatewayStats
};
