const express = require("express");
const request = require("supertest");

describe("Rate Limiting & Proxy Client IP Trust Verification", () => {
  afterEach(() => {
    delete process.env.RATE_LIMIT_AUTH_MAX;
    delete process.env.RATE_LIMIT_AUTH_WINDOW_MS;
    jest.resetModules();
  });

  test("enforces strict auth limit after N attempts and blocks spoofed X-Forwarded-For bypass behind 1 proxy hop", async () => {
    process.env.RATE_LIMIT_AUTH_MAX = "5";
    process.env.RATE_LIMIT_AUTH_WINDOW_MS = "60000";
    jest.resetModules();

    const { authLimiter } = require("../middleware/rateLimitMiddleware");
    const proxyApp = express();
    // Same production setting: 1 trusted reverse proxy (Nginx)
    proxyApp.set("trust proxy", 1);
    proxyApp.post("/login", authLimiter, (req, res) => {
      res.status(401).json({ success: false, detectedIp: req.ip });
    });

    const realClientIp = "203.0.113.77";

    // First 5 login attempts for this client succeed in reaching the handler
    for (let i = 0; i < 5; i += 1) {
      const res = await request(proxyApp)
        .post("/login")
        .set("X-Forwarded-For", `10.0.0.${i + 1}, ${realClientIp}`);
      expect(res.status).toBe(401);
      expect(res.body.detectedIp).toBe(realClientIp);
    }

    // 6th attempt from same client IP is blocked with 429
    const blocked = await request(proxyApp)
      .post("/login")
      .set("X-Forwarded-For", realClientIp);
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("RATE_LIMIT_EXCEEDED");

    // Attacker prepending spoofed X-Forwarded-For IPs still resolves to rightmost proxy hop (realClientIp) -> 429
    for (const spoofedIp of ["1.1.1.1", "8.8.8.8", "198.51.100.42"]) {
      const spoofAttempt = await request(proxyApp)
        .post("/login")
        .set("X-Forwarded-For", `${spoofedIp}, ${realClientIp}`);
      expect(spoofAttempt.status).toBe(429);
    }
  });

  test("allows 100+ anonymous GET list and search requests from a shared IP without 429", async () => {
    jest.resetModules();
    const { publicGetLimiter, searchLimiter } = require("../middleware/rateLimitMiddleware");
    const sharedIp = "198.51.100.120";

    const browseApp = express();
    browseApp.set("trust proxy", 1);
    browseApp.get("/api/products", publicGetLimiter, (_req, res) => res.json({ ok: true }));
    browseApp.get("/api/products/search", publicGetLimiter, searchLimiter, (_req, res) => res.json({ ok: true }));

    for (let i = 0; i < 100; i += 1) {
      const target = i % 2 === 0 ? "/api/products" : "/api/products/search";
      const res = await request(browseApp)
        .get(target)
        .set("X-Forwarded-For", sharedIp);
      expect(res.status).toBe(200);
    }
  });
});
