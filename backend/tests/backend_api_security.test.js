const request = require("supertest");
const app = require("../app");
const { pool } = require("../config/db");
const { createTestUser, createTestSeller, createTestProduct, cleanTestData } = require("./setup");
const { signAccessToken } = require("../utils/token");

describe("Backend API Security & Validation Hardening", () => {
  const testEmails = [];
  const testProducts = [];
  const testSellers = [];
  const testNotificationIds = [];

  afterAll(async () => {
    if (testNotificationIds.length > 0) {
      const ph = testNotificationIds.map(() => "?").join(",");
      await pool.execute(`DELETE FROM notifications WHERE id IN (${ph})`, testNotificationIds);
    }
    await cleanTestData(testEmails, testProducts, [], testSellers);
  });

  test("POST /api/orders rejects expired products, seller self-orders, and >50 line items", async () => {
    const sellerUser = await createTestUser({ email: `sec_ord_seller_${Date.now()}@example.com`, role: "seller" });
    const seller = await createTestSeller({ user: sellerUser });
    const buyer = await createTestUser({ email: `sec_ord_buyer_${Date.now()}@example.com`, role: "customer" });
    const expiredProd = await createTestProduct({ sellerId: seller.id, name: "Expired Milk", price: 30, mrp: 50, stock: 5 });
    const activeProd = await createTestProduct({ sellerId: seller.id, name: "Fresh Bread", price: 40, mrp: 60, stock: 5 });

    await pool.execute("UPDATE products SET expiry_date = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE id = ?", [expiredProd.id]);

    testEmails.push(sellerUser.email, buyer.email);
    testSellers.push(seller.id);
    testProducts.push(expiredProd.id, activeProd.id);

    const buyerToken = signAccessToken(buyer);
    const sellerToken = signAccessToken(sellerUser);

    // 1. Expired product cannot be ordered
    const expRes = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ sellerId: seller.id, items: [{ productId: expiredProd.id, quantity: 1 }] });
    expect(expRes.status).toBe(400);

    // 2. Seller cannot buy their own product
    const selfRes = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ sellerId: seller.id, items: [{ productId: activeProd.id, quantity: 1 }] });
    expect(selfRes.status).toBe(400);

    // 3. Array length > 50 is rejected
    const oversizedItems = Array.from({ length: 51 }, () => ({ productId: activeProd.id, quantity: 1 }));
    const arrayRes = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ sellerId: seller.id, items: oversizedItems });
    expect(arrayRes.status).toBe(422);
  });

  test("GET /api/sellers/products requires seller/admin role and PATCH /api/sellers/orders/:id/status validates params", async () => {
    const buyer = await createTestUser({ email: `sec_buyer_role_${Date.now()}@example.com`, role: "customer" });
    const sellerUser = await createTestUser({ email: `sec_seller_role_${Date.now()}@example.com`, role: "seller" });
    const seller = await createTestSeller({ user: sellerUser });

    testEmails.push(buyer.email, sellerUser.email);
    testSellers.push(seller.id);

    const buyerToken = signAccessToken(buyer);
    const sellerToken = signAccessToken(sellerUser);

    const buyerProbe = await request(app)
      .get("/api/sellers/products")
      .set("Authorization", `Bearer ${buyerToken}`);
    expect(buyerProbe.status).toBe(403);

    const badOrderId = await request(app)
      .patch("/api/sellers/orders/not-an-id/status")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ status: "confirmed" });
    expect(badOrderId.status).toBe(422);

    const badStatus = await request(app)
      .patch("/api/sellers/orders/1/status")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ status: "hacked_status" });
    expect(badStatus.status).toBe(400);
  });

  test("Notifications endpoints enforce admin-only send, payload bounds, and user isolation", async () => {
    const buyer = await createTestUser({ email: `sec_notif_buyer_${Date.now()}@example.com`, role: "customer" });
    const admin = await createTestUser({ email: `sec_notif_admin_${Date.now()}@example.com`, role: "admin", enable2FA: true });
    testEmails.push(buyer.email, admin.email);

    const buyerToken = signAccessToken(buyer);
    const adminToken = signAccessToken(admin);

    const forbiddenSend = await request(app)
      .post("/api/notifications")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ userId: buyer.id, title: "Spoof", message: "Spoofed notification" });
    expect(forbiddenSend.status).toBe(403);

    const tooLongMsg = await request(app)
      .post("/api/notifications")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ userId: buyer.id, title: "Alert", message: "x".repeat(2005) });
    expect(tooLongMsg.status).toBe(422);

    const validSend = await request(app)
      .post("/api/notifications")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ userId: buyer.id, title: "Order Update", message: "Your item is ready" });
    expect(validSend.status).toBe(201);
    testNotificationIds.push(validSend.body.data.id);

    const listRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${buyerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((n) => n.id === validSend.body.data.id)).toBe(true);
  });

  test("Security admin routes validate query/body inputs and enforce admin+2FA authorization", async () => {
    const buyer = await createTestUser({ email: `sec_evt_buyer_${Date.now()}@example.com`, role: "customer" });
    const adminNo2fa = await createTestUser({ email: `sec_evt_no2fa_${Date.now()}@example.com`, role: "admin", enable2FA: false });
    const admin = await createTestUser({ email: `sec_evt_admin_${Date.now()}@example.com`, role: "admin", enable2FA: true });
    testEmails.push(buyer.email, adminNo2fa.email, admin.email);

    const buyerToken = signAccessToken(buyer);
    const no2faToken = signAccessToken(adminNo2fa);
    const adminToken = signAccessToken(admin);

    expect((await request(app).get("/api/security/events").set("Authorization", `Bearer ${buyerToken}`)).status).toBe(403);
    expect((await request(app).get("/api/security/events").set("Authorization", `Bearer ${no2faToken}`)).status).toBe(403);

    const badSeverity = await request(app)
      .get("/api/security/events?severity=INVALID")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(badSeverity.status).toBe(422);

    const badClear = await request(app)
      .post("/api/security/clear-lockout")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email: "not-an-email\r\ninjected", ip: "999.999.999.999" });
    expect(badClear.status).toBe(422);

    const validClear = await request(app)
      .post("/api/security/clear-lockout")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email: "unlock.target@example.com" });
    expect(validClear.status).toBe(200);
  });

  test("Soft-deleted product rejects fraud reports (404) and location verify bounds input", async () => {
    const sellerUser = await createTestUser({ email: `sec_rep_seller_${Date.now()}@example.com`, role: "seller" });
    const seller = await createTestSeller({ user: sellerUser });
    const buyer = await createTestUser({ email: `sec_rep_buyer_${Date.now()}@example.com`, role: "customer" });
    const deletedProd = await createTestProduct({ sellerId: seller.id, status: "deleted" });
    testEmails.push(sellerUser.email, buyer.email);
    testSellers.push(seller.id);
    testProducts.push(deletedProd.id);

    const buyerToken = signAccessToken(buyer);

    const reportRes = await request(app)
      .post(`/api/products/${deletedProd.id}/report`)
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({ reason: "fake_product", description: "Should reject deleted item" });
    expect(reportRes.status).toBe(404);

    const locValid = await request(app).get("/api/locations/verify?state=Tamil%20Nadu");
    expect(locValid.status).toBe(200);

    const locInvalid = await request(app).get("/api/locations/verify?state=NotARealState");
    expect(locInvalid.status).toBe(400);
  });
});
