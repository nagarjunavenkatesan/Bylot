const request = require("supertest");
const fs = require("fs");
const path = require("path");
const app = require("../app");
const env = require("../config/env");
const { pool } = require("../config/db");
const { createTestUser, createTestSeller, createTestProduct, cleanTestData } = require("./setup");
const { signAccessToken } = require("../utils/token");
const { appCache, invalidateProductCaches } = require("../utils/cache");
const { CircuitBreaker, CircuitBreakerOpenError, CircuitBreakerTimeoutError, STATES } = require("../utils/circuitBreaker");
const googleAuthService = require("../services/googleAuthService");
const emailService = require("../services/emailService");

describe("10 Production Architecture Concepts — Integration & Unit Verification", () => {
  let adminUser;
  let adminToken;
  let sellerUser;
  let sellerToken;
  let sellerProfile;
  let testProduct;
  let categoryId;
  const createdEmails = [];

  beforeAll(async () => {
    const ts = Date.now();
    const adminEmail = `gw_admin_${ts}@bylot.test`;
    const sellerEmail = `gw_seller_${ts}@bylot.test`;
    createdEmails.push(adminEmail, sellerEmail);

    adminUser = await createTestUser({ email: adminEmail, role: "admin" });
    adminToken = signAccessToken(adminUser);

    sellerUser = await createTestUser({ email: sellerEmail, role: "seller" });
    sellerToken = signAccessToken(sellerUser);

    sellerProfile = await createTestSeller({ user: sellerUser });

    const [catRows] = await pool.query("SELECT id FROM categories WHERE is_active = TRUE LIMIT 1");
    categoryId = catRows[0]?.id || 1;

    testProduct = await createTestProduct({
      sellerId: sellerProfile.id,
      categoryId,
      name: "GW Test Milk 1L",
      price: 60,
      mrp: 100,
      stock: 10,
      status: "active"
    });
    invalidateProductCaches();
  });

  afterAll(async () => {
    googleAuthService.googleAuthBreaker.reset();
    emailService.emailBreaker.reset();
    await cleanTestData(createdEmails, [testProduct.id], [], [sellerProfile.id]);
  });

  describe("01. Rate Limiting (MCP/AI & Search/Auth)", () => {
    test("MCP endpoint enforces 20 req/min per user and returns 429 with clear message on 21st request", async () => {
      for (let i = 0; i < 20; i++) {
        const res = await request(app)
          .get("/mcp/manifest")
          .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(200);
        expect(res.headers["ratelimit-limit"]).toBe("20");
      }

      const blocked = await request(app)
        .get("/mcp/manifest")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(blocked.status).toBe(429);
      expect(blocked.body.success).toBe(false);
      expect(blocked.body.code).toBe("RATE_LIMIT_EXCEEDED");
      expect(blocked.body.message).toMatch(/20 requests per minute/i);
    });
  });

  describe("02. Caching & Deterministic Cache Invalidation", () => {
    test("Slowest reads (products, nearby, product detail, categories, category products, admin dashboard) cache HIT/MISS and invalidate on mutation", async () => {
      invalidateProductCaches();
      appCache.invalidateNamespace("categories");

      // 1. Product list
      const p1 = await request(app).get("/api/products?limit=5");
      expect(p1.status).toBe(200);
      expect(p1.headers["x-cache"]).toBe("MISS");
      expect(p1.headers["cache-control"]).toMatch(/public, max-age=30, stale-while-revalidate=60/);
      expect(typeof p1.body.meta.hasMore).toBe("boolean");

      const p2 = await request(app).get("/api/products?limit=5");
      expect(p2.status).toBe(200);
      expect(p2.headers["x-cache"]).toBe("HIT");

      // 2. Geo nearby query
      const n1 = await request(app).get("/api/products/nearby?latitude=13.0827&longitude=80.2707&radiusKm=10");
      expect(n1.status).toBe(200);
      expect(n1.headers["x-cache"]).toBe("MISS");

      const n2 = await request(app).get("/api/products/nearby?latitude=13.0827&longitude=80.2707&radiusKm=10");
      expect(n2.status).toBe(200);
      expect(n2.headers["x-cache"]).toBe("HIT");

      // 3. Single product detail
      const d1 = await request(app).get(`/api/products/${testProduct.id}`);
      expect(d1.status).toBe(200);
      expect(d1.headers["x-cache"]).toBe("MISS");

      const d2 = await request(app).get(`/api/products/${testProduct.id}`);
      expect(d2.status).toBe(200);
      expect(d2.headers["x-cache"]).toBe("HIT");

      // 4. Categories & Category Products
      const c1 = await request(app).get("/api/categories");
      expect(c1.status).toBe(200);
      expect(c1.headers["x-cache"]).toBe("MISS");
      const c2 = await request(app).get("/api/categories");
      expect(c2.headers["x-cache"]).toBe("HIT");

      const cp1 = await request(app).get(`/api/categories/${categoryId}/products`);
      expect(cp1.status).toBe(200);
      expect(cp1.headers["x-cache"]).toBe("MISS");
      const cp2 = await request(app).get(`/api/categories/${categoryId}/products`);
      expect(cp2.headers["x-cache"]).toBe("HIT");

      // 5. Admin dashboard analytics
      const ad1 = await request(app)
        .get("/api/admin/dashboard")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(ad1.status).toBe(200);
      expect(ad1.headers["x-cache"]).toBe("MISS");
      expect(ad1.headers["cache-control"]).toBe("no-store");

      const ad2 = await request(app)
        .get("/api/admin/dashboard")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(ad2.status).toBe(200);
      expect(ad2.headers["x-cache"]).toBe("HIT");

      // 6. Product status mutation immediately invalidates product, detail, category, and dashboard caches
      const upd = await request(app)
        .patch(`/api/admin/products/${testProduct.id}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "inactive" });
      expect(upd.status).toBe(200);

      const dAfter = await request(app).get(`/api/products/${testProduct.id}`);
      expect(dAfter.status).toBe(404);

      const adAfter = await request(app)
        .get("/api/admin/dashboard")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adAfter.headers["x-cache"]).toBe("MISS");

      // Restore active status for remaining assertions
      await request(app)
        .patch(`/api/admin/products/${testProduct.id}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "active" });
    });

    test("Static Indian locations endpoints emit public Cache-Control header", async () => {
      const res = await request(app).get("/api/locations/states");
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toMatch(/public, max-age=86400/);
    });
  });

  describe("03-07. API Gateway, Nginx Reverse Proxy, Load Balancing & Multi-Stage Docker", () => {
    test("API Gateway attaches X-Request-Id, X-Response-Time, and default no-store on private endpoints", async () => {
      const res = await request(app)
        .get("/api/users/profile")
        .set("Authorization", `Bearer ${sellerToken}`)
        .set("X-Request-Id", "req-trace-abc-123");

      expect(res.status).toBe(200);
      expect(res.headers["x-request-id"]).toBe("req-trace-abc-123");
      expect(res.headers["x-response-time"]).toMatch(/^\d+\.\d+ms$/);
      expect(res.headers["cache-control"]).toBe("no-store");

      // Generates valid UUID when X-Request-Id not provided
      const resAuto = await request(app).get("/api/config");
      expect(resAuto.status).toBe(200);
      expect(resAuto.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/i);
    });

    test("Reverse proxy and Docker multi-stage configs include load balancing, upload limits, and non-root security", () => {
      const rootDir = path.resolve(__dirname, "../..");
      const containerNginx = fs.readFileSync(path.join(rootDir, "bylot/nginx.conf"), "utf8");
      const hostNginx = fs.readFileSync(path.join(rootDir, "deploy/nginx/bylot.in.conf"), "utf8");
      const backendDocker = fs.readFileSync(path.join(rootDir, "backend/Dockerfile"), "utf8");
      const feDockerIgnore = fs.existsSync(path.join(rootDir, "bylot/.dockerignore"));

      expect(containerNginx).toContain("upstream bylot_backend");
      expect(containerNginx).toContain("least_conn;");
      expect(containerNginx).toContain("client_max_body_size 10M;");
      expect(containerNginx).toContain("proxy_next_upstream");

      expect(hostNginx).toContain("upstream bylot_frontend_pool");
      expect(hostNginx).toContain("Strict-Transport-Security");

      expect(backendDocker).toContain("AS builder");
      expect(backendDocker).toContain("AS runner");
      expect(backendDocker).toContain("USER node");
      expect(feDockerIgnore).toBe(true);
    });
  });

  describe("08 & 09. Probes & Service Discovery", () => {
    test("/health/live, /ready, and /health/ready return process, DB, circuit, and cache diagnostics", async () => {
      const live = await request(app).get("/health/live");
      expect(live.status).toBe(200);
      expect(live.body.data.status).toBe("up");

      const rootReady = await request(app).get("/ready");
      expect(rootReady.status).toBe(200);
      expect(rootReady.body.data.database).toBe("connected");

      const ready = await request(app).get("/health/ready");
      expect(ready.status).toBe(200);
      expect(ready.body.data.database).toBe("connected");
      expect(ready.body.data.circuits).toBeDefined();
      expect(ready.body.data.circuits.smtp_email).toBeDefined();
      expect(ready.body.data.circuits.google_oauth).toBeDefined();

      // Verify /ready fails closed with HTTP 503 when database is down
      const origGetConn = pool.getConnection;
      pool.getConnection = jest.fn().mockRejectedValueOnce(new Error("ECONNREFUSED"));
      try {
        const downReady = await request(app).get("/ready");
        expect(downReady.status).toBe(503);
        expect(downReady.body.success).toBe(false);
        expect(downReady.body.data.database).toBe("disconnected");
      } finally {
        pool.getConnection = origGetConn;
      }
    });

    test("Service Discovery resolves dynamic SITE_URL without hardcoded fallback lock-in", () => {
      expect(env.siteUrl).toBeTruthy();
      expect(env.siteUrl).not.toMatch(/\/$/);
    });
  });

  describe("10. Circuit Breaker (State Machine, Timeouts & External Services)", () => {
    test("CircuitBreaker transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED and enforces timeouts", async () => {
      const breaker = new CircuitBreaker("test_service", {
        timeoutMs: 40,
        failureThreshold: 2,
        resetTimeoutMs: 60
      });

      expect(breaker.state).toBe(STATES.CLOSED);

      // 1st failure: timeout
      await expect(
        breaker.execute(() => new Promise((resolve) => setTimeout(() => resolve("late"), 150)))
      ).rejects.toBeInstanceOf(CircuitBreakerTimeoutError);
      expect(breaker.state).toBe(STATES.CLOSED);

      // 2nd failure: trips breaker to OPEN
      await expect(
        breaker.execute(() => Promise.reject(new Error("Upstream 503")))
      ).rejects.toThrow("Upstream 503");
      expect(breaker.state).toBe(STATES.OPEN);

      // While OPEN, calls fail fast without executing fn
      let executed = false;
      const fallbackResult = await breaker.execute(
        async () => {
          executed = true;
          return "should-not-run";
        },
        (err) => ({ ok: false, circuitOpen: err instanceof CircuitBreakerOpenError })
      );
      expect(executed).toBe(false);
      expect(fallbackResult).toEqual({ ok: false, circuitOpen: true });

      // Wait for cooldown -> HALF_OPEN -> success closes breaker
      await new Promise((r) => setTimeout(r, 75));
      const recovered = await breaker.execute(async () => "recovered");
      expect(recovered).toBe("recovered");
      expect(breaker.state).toBe(STATES.CLOSED);
    });

    test("googleAuthService does NOT trip circuit on 401 invalid token, DOES trip on upstream outage and returns 503 fallback", async () => {
      googleAuthService.googleAuthBreaker.reset();

      const fakeInvalidClient = {
        verifyIdToken: async () => {
          throw new Error("Wrong number of segments in token");
        }
      };

      // Invalid token errors must yield 401 and leave breaker CLOSED
      for (let i = 0; i < 4; i++) {
        await expect(googleAuthService.verifyGoogleIdToken("bad.jwt", fakeInvalidClient)).rejects.toMatchObject({
          statusCode: 401
        });
      }
      expect(googleAuthService.googleAuthBreaker.state).toBe(STATES.CLOSED);

      // Network / upstream outage trips breaker after threshold (3) and surfaces friendly 503
      const fakeDownClient = {
        verifyIdToken: async () => {
          const err = new Error("connect ECONNREFUSED 142.250.0.1:443");
          err.code = "ECONNREFUSED";
          throw err;
        }
      };

      for (let i = 0; i < 3; i++) {
        await expect(googleAuthService.verifyGoogleIdToken("valid.looking.jwt", fakeDownClient)).rejects.toMatchObject({
          statusCode: 503
        });
      }
      expect(googleAuthService.googleAuthBreaker.state).toBe(STATES.OPEN);

      // Next call short-circuits cleanly with 503 even before touching client
      await expect(googleAuthService.verifyGoogleIdToken("valid.looking.jwt", fakeDownClient)).rejects.toMatchObject({
        statusCode: 503
      });

      googleAuthService.googleAuthBreaker.reset();
    });

    test("emailService skips gracefully and fast-fails via circuit breaker without hanging", async () => {
      emailService.emailBreaker.reset();
      const res = await emailService.sendPasswordResetEmail("nobody@example.com", "sample-token");
      expect(res.delivered).toBe(false);
      expect(res.resetUrl).toContain("/reset-password?token=sample-token");
    });
  });
});
