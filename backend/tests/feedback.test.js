const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");

const TEST_FEEDBACK_FILE = path.join(os.tmpdir(), `bylot-feedback-test-${process.pid}-${Date.now()}.json`);
process.env.FEEDBACK_STORAGE_FILE = TEST_FEEDBACK_FILE;

const app = require("../app");
const { createTestUser, cleanTestData } = require("./setup");
const { signAccessToken } = require("../utils/token");

describe("Feedback Page API & Separate Backend File Storage", () => {
  const testEmails = [];

  afterAll(async () => {
    try {
      if (fs.existsSync(TEST_FEEDBACK_FILE)) {
        fs.unlinkSync(TEST_FEEDBACK_FILE);
      }
    } catch {
      // ignore cleanup error
    }
    delete process.env.FEEDBACK_STORAGE_FILE;
    await cleanTestData(testEmails);
  });

  test("POST /api/feedback and /api/v1/feedback persist bug & improvement entries into the separate JSON file", async () => {
    const bugRes = await request(app)
      .post("/api/feedback")
      .send({
        category: "problem",
        severity: "high",
        subject: "Search filter resets scroll position",
        description: "When filtering products by Vegetables on mobile, the list jumps unexpectedly.",
        pageUrl: "/browse",
        rating: 4,
        name: "Guest Tester",
        email: "guest.feedback@example.com"
      });

    expect(bugRes.status).toBe(201);
    expect(bugRes.body.success).toBe(true);
    expect(bugRes.body.data.id).toMatch(/^FB-[A-F0-9]{8}$/);
    expect(bugRes.body.data.category).toBe("problem");

    const buyer = await createTestUser({
      email: `fb_buyer_${Date.now()}@example.com`,
      role: "customer"
    });
    testEmails.push(buyer.email);
    const buyerToken = signAccessToken(buyer);

    const impRes = await request(app)
      .post("/api/v1/feedback")
      .set("Authorization", `Bearer ${buyerToken}`)
      .send({
        category: "improvement",
        subject: "Add Untouched Food quick filter shortcut",
        description: "It would help buyers find untouched surplus food directly from the top bar.",
        pageUrl: "/"
      });

    expect(impRes.status).toBe(201);
    expect(impRes.body.data.category).toBe("improvement");

    expect(fs.existsSync(TEST_FEEDBACK_FILE)).toBe(true);
    const stored = JSON.parse(fs.readFileSync(TEST_FEEDBACK_FILE, "utf8"));
    expect(Array.isArray(stored)).toBe(true);
    expect(stored.length).toBe(2);

    expect(stored[0].subject).toBe("Search filter resets scroll position");
    expect(stored[0].userRole).toBe("guest");
    expect(stored[0].userId).toBeNull();

    expect(stored[1].subject).toBe("Add Untouched Food quick filter shortcut");
    expect(stored[1].userId).toBe(buyer.id);
    expect(stored[1].userRole).toBe("customer");
  });

  test("POST /api/feedback accepts ultra-simple quick feedback without subject", async () => {
    const res = await request(app)
      .post("/api/feedback")
      .send({
        category: "problem",
        description: "Search slow on phone"
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toMatch(/^FB-/);

    const saved = JSON.parse(fs.readFileSync(TEST_FEEDBACK_FILE, "utf8"));
    expect(saved[saved.length - 1].subject).toBe("Search slow on phone");
    expect(saved[saved.length - 1].category).toBe("problem");
  });

  test("POST /api/feedback validates required fields and rejects malformed input (422)", async () => {
    const res = await request(app)
      .post("/api/feedback")
      .send({
        category: "invalid_type",
        subject: "Hi",
        description: "bad",
        rating: 9,
        email: "not-an-email"
      });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  test("Admin can inspect stored feedback via GET /api/admin/feedback while buyers/guests are denied, and /private is 403", async () => {
    const buyer = await createTestUser({
      email: `fb_unauth_${Date.now()}@example.com`,
      role: "customer"
    });
    const admin = await createTestUser({
      email: `fb_admin_${Date.now()}@example.com`,
      role: "admin",
      enable2FA: true
    });
    testEmails.push(buyer.email, admin.email);

    const guestList = await request(app).get("/api/admin/feedback");
    expect(guestList.status).toBe(401);

    const buyerList = await request(app)
      .get("/api/admin/feedback")
      .set("Authorization", `Bearer ${signAccessToken(buyer)}`);
    expect(buyerList.status).toBe(403);

    const directPrivate = await request(app).get("/private/feedback/feedback-submissions.json");
    expect(directPrivate.status).toBe(403);

    const adminList = await request(app)
      .get("/api/admin/feedback")
      .set("Authorization", `Bearer ${signAccessToken(admin)}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.success).toBe(true);
    expect(Array.isArray(adminList.body.data)).toBe(true);
    expect(adminList.body.data.length).toBeGreaterThanOrEqual(2);
  });
});
