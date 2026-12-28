const request = require("supertest");
const app = require("../app");
const { pool } = require("../config/db");
const { createTestUser, createTestSeller, createTestProduct, cleanTestData } = require("./setup");
const { signAccessToken } = require("../utils/token");
const { authenticator } = require("otplib");
const fs = require("fs");
const path = require("path");
const accountLockout = require("../security/accountLockout");

describe("Hosting Safety Fixes (TDD)", () => {
  const testEmails = [];
  const testProductIds = [];
  const testSellerIds = [];
  const testCategoryIds = [];
  const testOrderIds = [];

  afterAll(async () => {
    await cleanTestData(testEmails, testProductIds, testOrderIds, testSellerIds);
    if (testCategoryIds.length > 0) {
      const ph = testCategoryIds.map(() => "?").join(",");
      await pool.execute(`DELETE FROM categories WHERE id IN (${ph})`, testCategoryIds);
    }
  });

  test("1. Unrelated user whose users.id equals product.seller_id cannot delete that shop's product (403)", async () => {
    const ownerUser = await createTestUser({
      email: `item1_owner_${Date.now()}@example.com`,
      role: "seller"
    });
    testEmails.push(ownerUser.email);

    // Create impostor user first so we have a guaranteed unused users.id >= existing max sellers.id
    const impostorUser = await createTestUser({
      email: `item1_impostor_${Date.now()}@example.com`,
      role: "customer"
    });
    testEmails.push(impostorUser.email);

    // Give impostor an own seller profile (different seller_id) or keep customer; ensure sellers row with id = impostorUser.id belongs to ownerUser
    const [existingSameSellerId] = await pool.execute("SELECT id FROM sellers WHERE id = ?", [impostorUser.id]);
    let targetSellerId;
    if (existingSameSellerId.length === 0) {
      await pool.execute(
        `INSERT INTO sellers (id, user_id, business_name, business_type, approval_status, status, country)
         VALUES (?, ?, 'Item1 Owner Mart', 'mixed', 'approved', 'active', 'India')`,
        [impostorUser.id, ownerUser.id]
      );
      targetSellerId = impostorUser.id;
    } else {
      const fallbackSeller = await createTestSeller({ user: ownerUser });
      targetSellerId = fallbackSeller.id;
      // Ensure an explicit colliding user row with id = targetSellerId? No, in clean test DB users.id >= sellers.id normally.
    }
    testSellerIds.push(targetSellerId);

    const product = await createTestProduct({
      sellerId: targetSellerId,
      name: "Item 1 Protected Shop Product",
      price: 50,
      mrp: 100
    });
    testProductIds.push(product.id);

    const impostorToken = signAccessToken(impostorUser);
    const delRes = await request(app)
      .delete(`/api/products/${product.id}`)
      .set("Authorization", `Bearer ${impostorToken}`);

    expect(delRes.status).toBe(403);
    const [rows] = await pool.execute("SELECT status FROM products WHERE id = ?", [product.id]);
    expect(rows[0].status).toBe("active");
  });

  test("2. resolveCategoryId creates missing category cleanly (no SQL placeholder mismatch) and seeded real categories exist", async () => {
    const sellerUser = await createTestUser({
      email: `item2_seller_${Date.now()}@example.com`,
      role: "seller"
    });
    const seller = await createTestSeller({ user: sellerUser });
    testEmails.push(sellerUser.email);
    testSellerIds.push(seller.id);

    const token = signAccessToken(sellerUser);
    const customCatName = `CustomSpices_${Date.now()}`;
    const futureExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const res = await request(app)
      .post("/api/sellers/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Artisan Masala Pack",
        category: customCatName,
        sellingPrice: 60,
        mrp: 100,
        stockQuantity: 10,
        expiryDate: futureExpiry
      });

    expect(res.status).toBe(201);
    expect(res.body.data.category_name).toBe(customCatName);
    testProductIds.push(res.body.data.id);
    if (res.body.data.category_id) {
      testCategoryIds.push(res.body.data.category_id);
    }

    const catsRes = await request(app).get("/api/categories");
    expect(catsRes.status).toBe(200);
    const names = catsRes.body.data.map((c) => c.name);
    for (const expectedName of ["Daily Essentials", "Vegetables", "Fruits", "Dairy", "Bakery", "Untouched Food"]) {
      expect(names).toContain(expectedName);
    }
  });

  test("3. Editing or updating status must NOT revive a soft-deleted product (seller or admin)", async () => {
    const sellerUser = await createTestUser({
      email: `item3_seller_${Date.now()}@example.com`,
      role: "seller"
    });
    const adminUser = await createTestUser({
      email: `item3_admin_${Date.now()}@example.com`,
      role: "admin",
      enable2FA: true
    });
    const seller = await createTestSeller({ user: sellerUser });
    const product = await createTestProduct({
      sellerId: seller.id,
      name: "Item 3 Soft Deleted Product",
      price: 80,
      mrp: 120
    });
    testEmails.push(sellerUser.email, adminUser.email);
    testSellerIds.push(seller.id);
    testProductIds.push(product.id);

    const sellerToken = signAccessToken(sellerUser);
    const adminToken = signAccessToken(adminUser);

    // Soft-delete the product
    const delRes = await request(app)
      .delete(`/api/sellers/products/${product.id}`)
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(delRes.status).toBe(200);

    // Attempt 1: Seller tries to revive via PUT /api/sellers/products/:id
    const sellerEditRes = await request(app)
      .put(`/api/sellers/products/${product.id}`)
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ name: "Revived by Seller", status: "active", stockQuantity: 5 });
    expect(sellerEditRes.status).toBeGreaterThanOrEqual(400);
    expect(sellerEditRes.status).toBeLessThan(500);

    // Attempt 2: Admin tries to revive via PUT /api/sellers/products/:id
    const adminEditRes = await request(app)
      .put(`/api/sellers/products/${product.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "active" });
    expect(adminEditRes.status).toBeGreaterThanOrEqual(400);
    expect(adminEditRes.status).toBeLessThan(500);

    // Attempt 3: Admin tries to revive via PATCH /api/admin/products/:id/status
    const adminStatusRes = await request(app)
      .patch(`/api/admin/products/${product.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "active" });
    expect(adminStatusRes.status).toBeGreaterThanOrEqual(400);
    expect(adminStatusRes.status).toBeLessThan(500);

    const [rows] = await pool.execute("SELECT status, deleted_at FROM products WHERE id = ?", [product.id]);
    expect(rows[0].status).toBe("deleted");
    expect(rows[0].deleted_at).not.toBeNull();
  });

  test("4. Restocking out_of_stock activates product, but restocking inactive/blocked never activates it", async () => {
    const sellerUser = await createTestUser({
      email: `item4_seller_${Date.now()}@example.com`,
      role: "seller"
    });
    const adminUser = await createTestUser({
      email: `item4_admin_${Date.now()}@example.com`,
      role: "admin",
      enable2FA: true
    });
    const seller = await createTestSeller({ user: sellerUser });
    const soldOutProd = await createTestProduct({ sellerId: seller.id, name: "Item4 SoldOut", price: 50, mrp: 80, stock: 0, status: "out_of_stock" });
    const inactiveProd = await createTestProduct({ sellerId: seller.id, name: "Item4 Inactive", price: 50, mrp: 80, stock: 0, status: "inactive" });
    const blockedProd = await createTestProduct({ sellerId: seller.id, name: "Item4 Blocked", price: 50, mrp: 80, stock: 0, status: "blocked" });

    testEmails.push(sellerUser.email, adminUser.email);
    testSellerIds.push(seller.id);
    testProductIds.push(soldOutProd.id, inactiveProd.id, blockedProd.id);

    const sellerToken = signAccessToken(sellerUser);
    const adminToken = signAccessToken(adminUser);

    // 1. Restocking out_of_stock without explicit status makes it active
    const restockRes = await request(app)
      .put(`/api/sellers/products/${soldOutProd.id}`)
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ stockQuantity: 8 });
    expect(restockRes.status).toBe(200);
    expect(restockRes.body.data.status).toBe("active");

    // 2. Restocking inactive without explicit status MUST stay inactive
    const inactiveRes = await request(app)
      .put(`/api/sellers/products/${inactiveProd.id}`)
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ stockQuantity: 10 });
    expect(inactiveRes.status).toBe(200);
    expect(inactiveRes.body.data.status).toBe("inactive");

    // 3. Restocking blocked (even by admin without explicit status) MUST stay blocked
    const blockedRes = await request(app)
      .put(`/api/sellers/products/${blockedProd.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ stockQuantity: 10 });
    expect(blockedRes.status).toBe(200);
    expect(blockedRes.body.data.status).toBe("blocked");
  });

  test("5. Admin cannot reopen a cancelled order (prevents double stock restoration)", async () => {
    const sellerUser = await createTestUser({
      email: `item5_seller_${Date.now()}@example.com`,
      role: "seller"
    });
    const buyer = await createTestUser({
      email: `item5_buyer_${Date.now()}@example.com`,
      role: "customer"
    });
    const adminUser = await createTestUser({
      email: `item5_admin_${Date.now()}@example.com`,
      role: "admin",
      enable2FA: true
    });
    const seller = await createTestSeller({ user: sellerUser });
    const product = await createTestProduct({ sellerId: seller.id, name: "Item5 Order Stock", price: 50, mrp: 80, stock: 10 });

    testEmails.push(sellerUser.email, buyer.email, adminUser.email);
    testSellerIds.push(seller.id);
    testProductIds.push(product.id);

    const buyerToken = signAccessToken(buyer);
    const adminToken = signAccessToken(adminUser);

    const ordRes = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ sellerId: seller.id, items: [{ productId: product.id, quantity: 3 }] });
    expect(ordRes.status).toBe(201);
    const orderId = ordRes.body.data.id;
    testOrderIds.push(orderId);

    const cancelRes = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ reason: "Changed mind" });
    expect(cancelRes.status).toBe(200);

    // Admin tries to reopen cancelled order
    const reopenRes = await request(app)
      .patch(`/api/sellers/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "confirmed" });
    expect(reopenRes.status).toBe(400);

    const [ordRows] = await pool.execute("SELECT status FROM orders WHERE id = ?", [orderId]);
    expect(ordRows[0].status).toBe("cancelled");

    const [prodRows] = await pool.execute("SELECT stock_quantity FROM products WHERE id = ?", [product.id]);
    expect(prodRows[0].stock_quantity).toBe(10);
  });

  test("6. Create and edit reject expired products and prices of 0 or less", async () => {
    const sellerUser = await createTestUser({
      email: `item6_seller_${Date.now()}@example.com`,
      role: "seller"
    });
    const seller = await createTestSeller({ user: sellerUser });
    const validProd = await createTestProduct({ sellerId: seller.id, name: "Item6 Valid", price: 50, mrp: 80, stock: 5 });

    testEmails.push(sellerUser.email);
    testSellerIds.push(seller.id);
    testProductIds.push(validProd.id);

    const token = signAccessToken(sellerUser);

    // 1. Create with sellingPrice = 0 -> rejected
    const zeroPriceRes = await request(app)
      .post("/api/sellers/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Zero Price Item", categoryId: 1, sellingPrice: 0, mrp: 50, stockQuantity: 2 });
    expect(zeroPriceRes.status).toBeGreaterThanOrEqual(400);
    expect(zeroPriceRes.status).toBeLessThan(500);

    // 2. Create with past expiryDate -> rejected
    const expiredCreateRes = await request(app)
      .post("/api/sellers/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Expired Item", categoryId: 1, sellingPrice: 20, mrp: 50, stockQuantity: 2, expiryDate: "2020-01-01" });
    expect(expiredCreateRes.status).toBeGreaterThanOrEqual(400);
    expect(expiredCreateRes.status).toBeLessThan(500);

    // 3. Edit with price = 0 (legacy alias) -> rejected
    const zeroEditRes = await request(app)
      .put(`/api/sellers/products/${validProd.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ price: 0, originalPrice: 50 });
    expect(zeroEditRes.status).toBeGreaterThanOrEqual(400);
    expect(zeroEditRes.status).toBeLessThan(500);

    // 4. Edit with past expiryDate -> rejected
    const expiredEditRes = await request(app)
      .put(`/api/sellers/products/${validProd.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ expiryDate: "2020-01-01" });
    expect(expiredEditRes.status).toBeGreaterThanOrEqual(400);
    expect(expiredEditRes.status).toBeLessThan(500);
  });

  test("7. Replacing existing admin 2FA authenticator requires current password and current 2FA code", async () => {
    const adminPass = "AdminReplace#2026!";
    const adminUser = await createTestUser({
      email: `item7_admin_${Date.now()}@example.com`,
      role: "admin",
      password: adminPass,
      enable2FA: true
    });
    testEmails.push(adminUser.email);
    const adminToken = signAccessToken(adminUser);
    const validTotp = authenticator.generate("JBSWY3DPEHPK3PXP");

    // 1. Missing password & TOTP -> rejected
    const missingRes = await request(app)
      .post("/api/admin/2fa/setup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(missingRes.status).toBe(401);

    // 2. Wrong password + valid TOTP -> rejected
    const wrongPassRes = await request(app)
      .post("/api/admin/2fa/setup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ password: "WrongPassword123!", currentTotp: validTotp });
    expect(wrongPassRes.status).toBe(401);

    // 3. Valid password + wrong TOTP -> rejected
    const wrongTotpRes = await request(app)
      .post("/api/admin/2fa/setup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ password: adminPass, currentTotp: "000000" });
    expect(wrongTotpRes.status).toBe(401);

    // 4. Valid password + valid current TOTP -> succeeds with new challenge
    const validRes = await request(app)
      .post("/api/admin/2fa/setup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ password: adminPass, currentTotp: validTotp });
    expect(validRes.status).toBe(200);
    expect(validRes.body.data.challengeId).toBeTruthy();
    expect(validRes.body.data.manualKey).toBeTruthy();
  });

  test("8. Docker defaults TRUST_PROXY_HOPS=2 and behind two Nginx proxies one visitor's lockouts do not block other visitors", async () => {
    const composePath = path.resolve(__dirname, "../../docker-compose.yml");
    const composeText = fs.readFileSync(composePath, "utf8");
    expect(composeText).toMatch(/TRUST_PROXY_HOPS:\s*\$\{TRUST_PROXY_HOPS:-2\}/);

    const visitorAUser = await createTestUser({
      email: `item8_a_${Date.now()}@example.com`,
      role: "customer",
      password: "Password@123!"
    });
    const visitorBUser = await createTestUser({
      email: `item8_b_${Date.now()}@example.com`,
      role: "customer",
      password: "Password@123!"
    });
    testEmails.push(visitorAUser.email, visitorBUser.email);

    const prevHops = app.get("trust proxy");
    app.set("trust proxy", 2);
    try {
      const hostNginxIp = "172.18.0.10";
      const visitorAIp = "198.51.100.11";
      const visitorBIp = "198.51.100.22";

      // Visitor A makes 5 failed logins through 2 proxies (Host Nginx + Container Nginx)
      for (let i = 0; i < 5; i += 1) {
        const failRes = await request(app)
          .post("/api/auth/login")
          .set("X-Forwarded-For", `${visitorAIp}, ${hostNginxIp}`)
          .send({ email: visitorAUser.email, password: "WrongPassword!" });
        expect(failRes.status).toBe(401);
      }

      // 6th attempt from Visitor A (even prepending a spoofed IP) is locked out with 429
      const lockedRes = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", `9.9.9.9, ${visitorAIp}, ${hostNginxIp}`)
        .send({ email: visitorAUser.email, password: "Password@123!" });
      expect(lockedRes.status).toBe(429);

      // Visitor B behind the exact same Host Nginx proxy IP is NOT locked out
      const visitorBRes = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", `${visitorBIp}, ${hostNginxIp}`)
        .send({ email: visitorBUser.email, password: "Password@123!" });
      expect(visitorBRes.status).toBe(200);
    } finally {
      app.set("trust proxy", prevHops);
      accountLockout.clearLockout(visitorAUser.email, "198.51.100.11");
      accountLockout.clearLockout(visitorBUser.email, "198.51.100.22");
    }
  });

  test("9. SKIP_SMTP_CHECK=false does NOT skip production SMTP check; only 'true' skips it", () => {
    const savedEnv = { ...process.env };
    try {
      process.env.NODE_ENV = "production";
      process.env.DB_HOST = "127.0.0.1";
      process.env.DB_USER = "bylot_test_user";
      process.env.DB_NAME = "bylot_test";
      process.env.DB_PASSWORD = "StrongProductionDbPassword#2026!!";
      process.env.JWT_ACCESS_SECRET = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4";
      process.env.JWT_REFRESH_SECRET = "f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1";
      process.env.REPORT_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      process.env.ENCRYPTION_KEY = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";
      process.env.ALLOWED_ORIGINS = "https://bylot.in";
      process.env.MCP_AUTH_KEY = "998877665544332211009988776655443322110099887766554433221100aabb";
      process.env.SMTP_HOST = "";
      process.env.SMTP_USER = "";
      process.env.SMTP_PASS = "";

      // 1. SKIP_SMTP_CHECK="false" must fail closed
      process.env.SKIP_SMTP_CHECK = "false";
      expect(() => {
        jest.isolateModules(() => {
          require("../config/env");
        });
      }).toThrow(/SMTP configuration is required/i);

      // 2. SKIP_SMTP_CHECK="1" must fail closed (only "true" skips)
      process.env.SKIP_SMTP_CHECK = "1";
      expect(() => {
        jest.isolateModules(() => {
          require("../config/env");
        });
      }).toThrow(/SMTP configuration is required/i);

      // 3. Only SKIP_SMTP_CHECK="true" allows boot without SMTP credentials
      process.env.SKIP_SMTP_CHECK = "true";
      expect(() => {
        jest.isolateModules(() => {
          require("../config/env");
        });
      }).not.toThrow();
    } finally {
      process.env = savedEnv;
    }
  });

  test("10. docker-compose.yml must not mask frontend /usr/share/nginx/html with a stale frontend_dist volume", () => {
    const composePath = path.resolve(__dirname, "../../docker-compose.yml");
    const composeText = fs.readFileSync(composePath, "utf8");
    expect(composeText).not.toMatch(/frontend_dist:\s*\/usr\/share\/nginx\/html/);
    expect(composeText).not.toMatch(/^\s*frontend_dist:\s*$/m);
    expect(composeText).toMatch(/FRONTEND_INTERNAL_URL:/);
  });

  test("11. DB TLS configuration supports separate MySQL 8 server and docs explicitly reject MariaDB", () => {
    const deploymentDoc = fs.readFileSync(path.resolve(__dirname, "../../DEPLOYMENT.md"), "utf8");
    const readmeDoc = fs.readFileSync(path.resolve(__dirname, "../../README.md"), "utf8");
    expect(deploymentDoc).toMatch(/MySQL 8/i);
    expect(deploymentDoc).toMatch(/MariaDB/i);
    expect(deploymentDoc).toMatch(/DB_SSL/);
    expect(readmeDoc).toMatch(/MySQL.*8\.0/i);
    expect(readmeDoc).toMatch(/MariaDB/i);

    const savedEnv = { ...process.env };
    try {
      process.env.NODE_ENV = "production";
      process.env.DB_HOST = "db.internal.example.com";
      process.env.DB_USER = "bylot_prod";
      process.env.DB_NAME = "bylot";
      process.env.DB_PASSWORD = "StrongProductionDbPassword#2026!!";
      process.env.JWT_ACCESS_SECRET = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4";
      process.env.JWT_REFRESH_SECRET = "f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1";
      process.env.REPORT_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      process.env.ENCRYPTION_KEY = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";
      process.env.MCP_AUTH_KEY = "998877665544332211009988776655443322110099887766554433221100aabb";
      process.env.ALLOWED_ORIGINS = "https://bylot.in";
      process.env.SKIP_SMTP_CHECK = "true";
      process.env.DB_SSL = "true";
      process.env.DB_SSL_REJECT_UNAUTHORIZED = "true";
      process.env.DB_SSL_CA = "-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----";

      let loadedEnv;
      jest.isolateModules(() => {
        loadedEnv = require("../config/env");
      });
      expect(loadedEnv.db.ssl).toBeDefined();
      expect(loadedEnv.db.ssl.rejectUnauthorized).toBe(true);
      expect(loadedEnv.db.ssl.ca).toContain("BEGIN CERTIFICATE");

      // Missing CA file path must fail loudly
      process.env.DB_SSL_CA = "/nonexistent/ca-cert-file.pem";
      expect(() => {
        jest.isolateModules(() => {
          require("../config/env");
        });
      }).toThrow(/DB_SSL_CA/i);
    } finally {
      process.env = savedEnv;
    }
  });
});
