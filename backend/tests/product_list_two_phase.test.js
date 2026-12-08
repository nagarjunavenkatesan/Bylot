const request = require("supertest");
const app = require("../app");
const { pool } = require("../config/db");
const { createTestUser, createTestSeller, createTestProduct, cleanTestData } = require("./setup");
const { invalidateProductCaches } = require("../utils/cache");

describe("Two-Phase Product List, Ordering, Pagination & Coalescing", () => {
  let approvedSellerUser;
  let approvedSeller;
  let pendingSellerUser;
  let pendingSeller;
  let categoryId;
  const createdEmails = [];
  const createdProductIds = [];
  const createdSellerIds = [];

  beforeAll(async () => {
    const ts = Date.now();
    const approvedEmail = `tp_approved_${ts}@bylot.test`;
    const pendingEmail = `tp_pending_${ts}@bylot.test`;
    createdEmails.push(approvedEmail, pendingEmail);

    approvedSellerUser = await createTestUser({ email: approvedEmail, role: "seller" });
    approvedSeller = await createTestSeller({ user: approvedSellerUser, approvalStatus: "approved", status: "active" });
    createdSellerIds.push(approvedSeller.id);

    pendingSellerUser = await createTestUser({ email: pendingEmail, role: "seller" });
    pendingSeller = await createTestSeller({ user: pendingSellerUser, approvalStatus: "pending", status: "inactive" });
    createdSellerIds.push(pendingSeller.id);

    const [catRows] = await pool.query("SELECT id FROM categories WHERE is_active = TRUE LIMIT 1");
    categoryId = catRows[0]?.id || 1;

    const specs = [
      { sellerId: approvedSeller.id, name: "TP Item Gamma 30", price: 30, mrp: 60 },
      { sellerId: pendingSeller.id, name: "TP Hidden Pending 15", price: 15, mrp: 60 },
      { sellerId: approvedSeller.id, name: "TP Item Alpha 10", price: 10, mrp: 60 },
      { sellerId: approvedSeller.id, name: "TP Item Beta 20", price: 20, mrp: 60 },
      { sellerId: approvedSeller.id, name: "TP Item Delta 40", price: 40, mrp: 80 },
      { sellerId: approvedSeller.id, name: "TP Item Epsilon 50", price: 50, mrp: 100 }
    ];

    for (const s of specs) {
      const p = await createTestProduct({
        sellerId: s.sellerId,
        categoryId,
        name: s.name,
        price: s.price,
        mrp: s.mrp,
        stock: 5,
        status: "active"
      });
      createdProductIds.push(p.id);
    }
    invalidateProductCaches();
  });

  afterAll(async () => {
    await cleanTestData(createdEmails, createdProductIds, [], createdSellerIds);
  });

  test("preserves exact SQL ordering across two-phase ID -> hydration lookup (price_asc & price_desc)", async () => {
    invalidateProductCaches();
    const ascRes = await request(app).get(
      `/api/products?sellerId=${approvedSeller.id}&sort=price_asc&limit=10`
    );
    expect(ascRes.status).toBe(200);
    const ascPrices = ascRes.body.data.map((p) => Number(p.selling_price));
    expect(ascPrices).toEqual([10, 20, 30, 40, 50]);

    invalidateProductCaches();
    const descRes = await request(app).get(
      `/api/products?sellerId=${approvedSeller.id}&sort=price_desc&limit=10`
    );
    expect(descRes.status).toBe(200);
    const descPrices = descRes.body.data.map((p) => Number(p.selling_price));
    expect(descPrices).toEqual([50, 40, 30, 20, 10]);
  });

  test("computes hasMore accurately across multi-page boundaries and exact last page", async () => {
    invalidateProductCaches();
    const page1 = await request(app).get(
      `/api/products?sellerId=${approvedSeller.id}&sort=price_asc&page=1&limit=3`
    );
    expect(page1.status).toBe(200);
    expect(page1.body.data.map((p) => Number(p.selling_price))).toEqual([10, 20, 30]);
    expect(page1.body.meta.hasMore).toBe(true);
    expect(page1.body.meta.approximate).toBe(true);

    const page2 = await request(app).get(
      `/api/products?sellerId=${approvedSeller.id}&sort=price_asc&page=2&limit=3`
    );
    expect(page2.status).toBe(200);
    expect(page2.body.data.map((p) => Number(p.selling_price))).toEqual([40, 50]);
    expect(page2.body.meta.hasMore).toBe(false);
    expect(page2.body.meta.approximate).toBe(false);
    expect(page2.body.meta.total).toBe(5);
  });

  test("excludes pending/inactive seller items without shorting approved page size and coalesces concurrent cold calls", async () => {
    invalidateProductCaches();
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app).get("/api/products?sort=price_asc&page=1&limit=5")
      )
    );

    const serialized = results.map((r) => {
      expect(r.status).toBe(200);
      expect(r.body.data.some((p) => p.name.includes("TP Hidden Pending"))).toBe(false);
      return JSON.stringify(r.body.data.map((p) => p.id));
    });

    for (const s of serialized) {
      expect(s).toBe(serialized[0]);
    }
  });
});
