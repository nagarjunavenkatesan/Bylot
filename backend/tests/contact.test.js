const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");

const TEST_CONTACT_FILE = path.join(os.tmpdir(), `bylot-contact-test-${process.pid}-${Date.now()}.json`);
process.env.CONTACT_STORAGE_FILE = TEST_CONTACT_FILE;

const app = require("../app");
const { createTestUser, cleanTestData } = require("./setup");
const { signAccessToken } = require("../utils/token");

describe("Contact Us API & Admin Messages Management", () => {
  const testEmails = [];

  afterAll(async () => {
    try {
      if (fs.existsSync(TEST_CONTACT_FILE)) {
        fs.unlinkSync(TEST_CONTACT_FILE);
      }
    } catch {
      // ignore cleanup error
    }
    delete process.env.CONTACT_STORAGE_FILE;
    await cleanTestData(testEmails);
  });

  test("POST /api/contact and /api/v1/contact persist messages and validate malformed input", async () => {
    const invalidRes = await request(app)
      .post("/api/contact")
      .send({
        name: "A",
        email: "bad-email",
        subject: "X",
        message: "hi"
      });
    expect(invalidRes.status).toBe(422);
    expect(invalidRes.body.success).toBe(false);

    const firstRes = await request(app)
      .post("/api/contact")
      .send({
        name: "Ravi Kumar",
        email: "ravi@example.com",
        subject: "Seller onboarding help",
        message: "How do I list near-expiry dairy products in Bengaluru?"
      });
    expect(firstRes.status).toBe(201);
    expect(firstRes.body.success).toBe(true);
    expect(firstRes.body.data.id).toMatch(/^MSG-[A-F0-9]{8}$/);

    const secondRes = await request(app)
      .post("/api/v1/contact")
      .send({
        name: "Priya Sharma",
        email: "priya@example.com",
        subject: "Bulk bakery listing",
        message: "Can our bakery upload daily evening surplus bread?"
      });
    expect(secondRes.status).toBe(201);
    expect(secondRes.body.data.id).toMatch(/^MSG-[A-F0-9]{8}$/);
  });

  test("Admin can list, view (mark read), delete single, and bulk delete selected contact messages", async () => {
    const anonRes = await request(app).get("/api/admin/contact-messages");
    expect(anonRes.status).toBe(401);

    const buyer = await createTestUser({
      email: `contact_buyer_${Date.now()}@example.com`,
      role: "customer"
    });
    testEmails.push(buyer.email);
    const buyerToken = signAccessToken(buyer);

    const buyerRes = await request(app)
      .get("/api/admin/contact-messages")
      .set("Authorization", `Bearer ${buyerToken}`);
    expect(buyerRes.status).toBe(403);

    const privateRes = await request(app).get("/private/contact/contact-messages.json");
    expect(privateRes.status).toBe(403);

    const admin = await createTestUser({
      email: `contact_admin_${Date.now()}@example.com`,
      role: "admin"
    });
    testEmails.push(admin.email);
    const adminToken = signAccessToken(admin);

    // Add a 3rd message so we can test single delete + bulk delete
    const thirdRes = await request(app)
      .post("/api/contact")
      .send({
        name: "Suresh Babu",
        email: "suresh@example.com",
        subject: "Store location update",
        message: "Please help update our shop address on Bylot."
      });
    expect(thirdRes.status).toBe(201);

    const listRes = await request(app)
      .get("/api/admin/contact-messages")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.messages.length).toBe(3);
    expect(listRes.body.data.unreadCount).toBe(3);

    const targetId = listRes.body.data.messages[0].id;
    const readRes = await request(app)
      .patch(`/api/admin/contact-messages/${targetId}/read`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.record.status).toBe("read");
    expect(readRes.body.data.unreadCount).toBe(2);

    const singleDelRes = await request(app)
      .delete(`/api/admin/contact-messages/${targetId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(singleDelRes.status).toBe(200);
    expect(singleDelRes.body.data.remainingTotal).toBe(2);

    const remainingIds = listRes.body.data.messages.slice(1).map((m) => m.id);
    const bulkDelRes = await request(app)
      .delete("/api/admin/contact-messages/selected")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ids: remainingIds });
    expect(bulkDelRes.status).toBe(200);
    expect(bulkDelRes.body.data.deletedCount).toBe(2);
    expect(bulkDelRes.body.data.remainingTotal).toBe(0);
  });
});
