const request = require("supertest");
const app = require("../app");
const { pool } = require("../config/db");
const { createTestUser, createTestSeller, cleanTestData } = require("./setup");
const { signAccessToken } = require("../utils/token");

describe("API v1 Versioning & Backward Compatibility Contracts", () => {
  const testEmails = [];
  const testProducts = [];
  const testSellers = [];

  afterAll(async () => {
    await cleanTestData(testEmails, testProducts, [], testSellers);
  });

  test("Health and public config endpoints respond identically on /api/v1/* and /api/*", async () => {
    const [liveV1, liveLegacy, healthV1, readyV1, cfgV1, cfgLegacy] = await Promise.all([
      request(app).get("/api/v1/health/live"),
      request(app).get("/api/health/live"),
      request(app).get("/api/v1/health"),
      request(app).get("/api/v1/ready"),
      request(app).get("/api/v1/config"),
      request(app).get("/api/config")
    ]);

    expect(liveV1.status).toBe(200);
    expect(liveLegacy.status).toBe(200);
    expect(liveV1.body.success).toBe(true);
    expect(healthV1.status).toBe(200);
    expect(readyV1.status).toBe(200);
    expect(healthV1.body.data.database).toBe("connected");
    expect(cfgV1.status).toBe(200);
    expect(cfgV1.body).toEqual(cfgLegacy.body);
  });

  test("Public marketplace reads match contract across /api/v1/* and /api/*", async () => {
    const [prodV1, prodLegacy, catV1, catLegacy, locV1, locLegacy] = await Promise.all([
      request(app).get("/api/v1/products?limit=5"),
      request(app).get("/api/products?limit=5"),
      request(app).get("/api/v1/categories"),
      request(app).get("/api/categories"),
      request(app).get("/api/v1/locations/states"),
      request(app).get("/api/locations/states")
    ]);

    expect(prodV1.status).toBe(200);
    expect(prodLegacy.status).toBe(200);
    expect(Array.isArray(prodV1.body.data)).toBe(true);
    expect(prodV1.body.meta).toBeDefined();
    expect(prodV1.body.data).toEqual(prodLegacy.body.data);

    expect(catV1.status).toBe(200);
    expect(catV1.body).toEqual(catLegacy.body);

    expect(locV1.status).toBe(200);
    expect(locV1.body).toEqual(locLegacy.body);
    expect(Array.isArray(locV1.body.data.regions)).toBe(true);
    expect(locV1.body.data.totalRegions).toBe(1);
    expect(locV1.body.data.regions[0].name).toBe("Tamil Nadu");
  });

  test("Android platform auth flow works end-to-end on /api/v1/auth/* and /api/v1/users/profile", async () => {
    const email = `android_v1_${Date.now()}@example.com`;
    const password = "AndroidStrongPassword123!";
    testEmails.push(email);

    const regRes = await request(app)
      .post("/api/v1/auth/register")
      .set("x-client-platform", "android")
      .send({
        name: "Android Tester",
        email,
        password,
        role: "customer"
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);

    // Mark email verified in test DB to simulate completed verification
    await pool.execute(
      "UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE email = ?",
      [email]
    );

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .set("x-client-platform", "android")
      .send({ email, password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.refreshToken).toBeTruthy();
    expect(loginRes.body.data.user.email).toBe(email);

    const { accessToken, refreshToken } = loginRes.body.data;

    // Fetch user profile via /api/v1/users/profile
    const profileRes = await request(app)
      .get("/api/v1/users/profile")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.email).toBe(email);

    // Rotate refresh token via /api/v1/auth/refresh-token (Android platform sends JSON refreshToken)
    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("x-client-platform", "android")
      .send({ refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();
    expect(refreshRes.body.data.refreshToken).toBeTruthy();
    expect(refreshRes.body.data.refreshToken).not.toBe(refreshToken);

    const newAccessToken = refreshRes.body.data.accessToken;
    const newRefreshToken = refreshRes.body.data.refreshToken;

    // Logout on /api/v1/auth/logout
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("x-client-platform", "android")
      .set("Authorization", `Bearer ${newAccessToken}`)
      .send({ refreshToken: newRefreshToken });
    expect(logoutRes.status).toBe(200);

    // Revoked access token is rejected on subsequent profile request
    const revokedProfileRes = await request(app)
      .get("/api/v1/users/profile")
      .set("Authorization", `Bearer ${newAccessToken}`);
    expect(revokedProfileRes.status).toBe(401);
  });

  test("Web cookie refresh uses Path=/api across /api/v1/auth/* and /api/auth/*", async () => {
    const email = `web_v1_${Date.now()}@example.com`;
    const password = "WebStrongPassword123!";
    testEmails.push(email);

    await createTestUser({ email, password, role: "customer", emailVerified: true });

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://localhost:5173")
      .send({ email, password });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    // Web browser requests with Origin must NOT leak refreshToken in JSON body
    expect(loginRes.body.data.refreshToken).toBeUndefined();

    const cookies = loginRes.headers["set-cookie"] || [];
    const refreshCookie = cookies.find((c) => c.startsWith("refreshToken="));
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toContain("Path=/api;");
    expect(refreshCookie).toContain("HttpOnly");

    const cookiePair = refreshCookie.split(";")[0];

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("Origin", "http://localhost:5173")
      .set("X-Requested-With", "bylot")
      .set("Cookie", [cookiePair]);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();
    expect(refreshRes.body.data.refreshToken).toBeUndefined();
  });

  test("Admin 2FA middleware behavior is consistent on /api/v1/admin/*", async () => {
    const email = `admin_v1_${Date.now()}@example.com`;
    testEmails.push(email);

    const admin = await createTestUser({
      email,
      role: "admin",
      status: "active",
      emailVerified: true,
      enable2FA: false
    });
    const token = signAccessToken(admin);

    // Self-service 2FA status is permitted during setup on /api/v1/admin/2fa/status
    const statusRes = await request(app)
      .get("/api/v1/admin/2fa/status")
      .set("Authorization", `Bearer ${token}`);
    expect(statusRes.status).toBe(200);

    // Business admin route requires completed 2FA setup on /api/v1/admin/users
    const usersRes = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", `Bearer ${token}`);
    expect(usersRes.status).toBe(403);
  });

  test("CORS preflight permits Web handshake and Android platform headers", async () => {
    const res = await request(app)
      .options("/api/v1/admin/users")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "Authorization,X-Requested-With,X-Bylot-Handshake,x-client-platform,x-api-key,X-Request-Id");

    expect([200, 204]).toContain(res.status);
    const allowed = (res.headers["access-control-allow-headers"] || "").toLowerCase();
    expect(allowed).toContain("x-bylot-handshake");
    expect(allowed).toContain("x-client-platform");
    expect(allowed).toContain("x-api-key");
    expect(allowed).toContain("x-request-id");
  });

  test("Admin without seller profile calling GET /api/v1/sellers/orders without sellerId gets 400 instead of 500", async () => {
    const email = `admin_orders_${Date.now()}@example.com`;
    testEmails.push(email);

    const admin = await createTestUser({
      email,
      role: "admin",
      status: "active",
      emailVerified: true,
      enable2FA: true
    });
    const token = signAccessToken(admin);

    const res = await request(app)
      .get("/api/v1/sellers/orders")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("Product validators reject unsafe imageUrl schemes (422) and allow https/uploads paths", async () => {
    const email = `seller_img_${Date.now()}@example.com`;
    testEmails.push(email);

    const user = await createTestUser({ email, role: "seller", status: "active", emailVerified: true });
    const seller = await createTestSeller({ user, approvalStatus: "approved", status: "active" });
    testSellers.push(seller.id);
    const token = signAccessToken(user);

    const badRes = await request(app)
      .post("/api/v1/sellers/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Invalid Scheme Product",
        categoryId: 1,
        mrp: 100,
        sellingPrice: 50,
        stockQuantity: 5,
        imageUrl: "javascript:alert(1)"
      });
    expect(badRes.status).toBe(422);

    const goodRes = await request(app)
      .post("/api/v1/sellers/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Safe Image Product",
        categoryId: 1,
        mrp: 100,
        sellingPrice: 50,
        stockQuantity: 5,
        imageUrl: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400"
      });
    expect(goodRes.status).toBe(201);
    if (goodRes.body?.data?.id) {
      testProducts.push(goodRes.body.data.id);
    }
  });

  test("Search, discounts, near-expiry, nearby, and orders endpoints match on /api/v1/* and /api/*", async () => {
    const email = `v1_buyer_${Date.now()}@example.com`;
    testEmails.push(email);
    const buyer = await createTestUser({ email, role: "customer", status: "active", emailVerified: true });
    const buyerToken = signAccessToken(buyer);

    const [
      searchV1, searchLegacy,
      discV1, discLegacy,
      expV1, expLegacy,
      nearbyV1, nearbyLegacy,
      ordersV1, notifV1
    ] = await Promise.all([
      request(app).get("/api/v1/products/search?q=milk&limit=5"),
      request(app).get("/api/products/search?q=milk&limit=5"),
      request(app).get("/api/v1/products/discounts?limit=5"),
      request(app).get("/api/products/discounts?limit=5"),
      request(app).get("/api/v1/products/near-expiry?days=14&limit=5"),
      request(app).get("/api/products/near-expiry?days=14&limit=5"),
      request(app).get("/api/v1/products/nearby?latitude=13.0827&longitude=80.2707&radiusKm=20"),
      request(app).get("/api/products/nearby?latitude=13.0827&longitude=80.2707&radiusKm=20"),
      request(app).get("/api/v1/orders").set("Authorization", `Bearer ${buyerToken}`),
      request(app).get("/api/v1/notifications").set("Authorization", `Bearer ${buyerToken}`)
    ]);

    expect(searchV1.status).toBe(200);
    expect(searchV1.body.data).toEqual(searchLegacy.body.data);
    expect(discV1.status).toBe(200);
    expect(discV1.body.data).toEqual(discLegacy.body.data);
    expect(expV1.status).toBe(200);
    expect(expV1.body.data).toEqual(expLegacy.body.data);
    expect(nearbyV1.status).toBe(200);
    expect(nearbyV1.body.data).toEqual(nearbyLegacy.body.data);
    expect(ordersV1.status).toBe(200);
    expect(Array.isArray(ordersV1.body.data)).toBe(true);
    expect(notifV1.status).toBe(200);
    expect(Array.isArray(notifV1.body.data)).toBe(true);
  });
});
