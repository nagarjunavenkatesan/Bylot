const request = require("supertest");
const app = require("../app");
const { createTestUser, createTestSeller, createTestProduct, cleanTestData } = require("./setup");
const { pool } = require("../config/db");
const { deleteUploadedImagePair, getThumbUrlOrPath } = require("../middleware/uploadMiddleware");
const { signAccessToken } = require("../utils/token");
const fs = require("fs");
const path = require("path");

describe("File Uploads Security and Validation", () => {
  const testEmails = [];
  const testSellerIds = [];
  let customerToken;
  let customerId;
  let rejectedSellerToken;
  let approvedSellerToken;
  let uploadedFilePath = null;
  let customerUploadedFilePath = null;

  beforeAll(async () => {
    // 1. Regular customer (direct listing enabled)
    const customer = await createTestUser({ email: `upload_cust_${Date.now()}@example.com`, role: "customer" });
    customerId = customer.id;
    testEmails.push(customer.email);
    customerToken = signAccessToken({ id: customer.id, email: customer.email, role: customer.role });

    // 2. Rejected seller (must remain blocked)
    const rejectedUser = await createTestUser({ email: `upload_rejected_${Date.now()}@example.com`, role: "seller" });
    testEmails.push(rejectedUser.email);
    const rejectedSeller = await createTestSeller({ user: rejectedUser, approvalStatus: "rejected", status: "inactive" });
    testSellerIds.push(rejectedSeller.id);
    rejectedSellerToken = signAccessToken({ id: rejectedUser.id, email: rejectedUser.email, role: rejectedUser.role });

    // 3. Approved seller
    const approvedUser = await createTestUser({ email: `upload_approved_${Date.now()}@example.com`, role: "seller" });
    testEmails.push(approvedUser.email);
    const approvedSeller = await createTestSeller({ user: approvedUser, approvalStatus: "approved", status: "active" });
    testSellerIds.push(approvedSeller.id);
    approvedSellerToken = signAccessToken({ id: approvedUser.id, email: approvedUser.email, role: approvedUser.role });
  });

  afterAll(async () => {
    if (uploadedFilePath) {
      deleteUploadedImagePair(uploadedFilePath);
    }
    if (customerUploadedFilePath) {
      deleteUploadedImagePair(customerUploadedFilePath);
    }
    if (customerId) {
      const [custSellers] = await pool.execute("SELECT id FROM sellers WHERE user_id = ?", [customerId]);
      for (const s of custSellers) testSellerIds.push(s.id);
    }
    await cleanTestData(testEmails, [], [], testSellerIds);
  });

  test("A text or HTML file renamed to .png is rejected with 400", async () => {
    const fakeImageBuffer = Buffer.from("<html><body><script>alert(1)</script></body></html>");
    const res = await request(app)
      .post("/api/sellers/uploads/product-image")
      .set("Authorization", `Bearer ${approvedSellerToken}`)
      .attach("productImage", fakeImageBuffer, "exploit.png");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid image file/i);
  });

  test("Active signed-in customer can upload product image directly (auto-activates seller)", async () => {
    const validPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const res = await request(app)
      .post("/api/sellers/uploads/product-image")
      .set("Authorization", `Bearer ${customerToken}`)
      .attach("productImage", validPng, "dot.png");

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.filename).toMatch(/^[0-9a-f-]{36}\.webp$/i);
    customerUploadedFilePath = path.join(process.cwd(), "uploads", "products", res.body.data.filename);
  });

  test("Rejected seller cannot upload product images (rejected with 403)", async () => {
    const validPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const res = await request(app)
      .post("/api/sellers/uploads/product-image")
      .set("Authorization", `Bearer ${rejectedSellerToken}`)
      .attach("productImage", validPng, "dot.png");

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  test("Approved seller can upload valid image and stored name is random .webp", async () => {
    const validPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const res = await request(app)
      .post("/api/sellers/uploads/product-image")
      .set("Authorization", `Bearer ${approvedSellerToken}`)
      .attach("productImage", validPng, "original-name.png");

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.filename).toBeDefined();
    // Stored name should not match original-name.png, but should end with .webp
    expect(res.body.data.filename).not.toContain("original-name");
    expect(res.body.data.filename).toMatch(/^[0-9a-f-]{36}\.webp$/i);

    // Track path for cleanup
    uploadedFilePath = path.join(process.cwd(), "uploads", "products", res.body.data.filename);
  });

  test("An oversized file returns 413", async () => {
    // 6MB buffer (limit is 5MB)
    const largeBuffer = Buffer.alloc(6 * 1024 * 1024, 0);
    const res = await request(app)
      .post("/api/sellers/uploads/product-image")
      .set("Authorization", `Bearer ${approvedSellerToken}`)
      .attach("productImage", largeBuffer, "large.jpg");

    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/exceeds/i);
  });

  test("Replacing product image deletes old .webp and _thumb.webp unless shared by another record", async () => {
    const validPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads");
    const urlToDisk = (url) => path.join(uploadRoot, url.replace(/^\/uploads\//, ""));

    const createdIds = [];
    const sellerRowRes = await pool.execute("SELECT id FROM sellers WHERE id = ?", [testSellerIds[1]]);
    const approvedSellerId = sellerRowRes[0][0].id;

    try {
      // 1. Create Product A with uploaded image
      const createRes = await request(app)
        .post("/api/sellers/products")
        .set("Authorization", `Bearer ${approvedSellerToken}`)
        .field("name", "Image Lifecycle Product A")
        .field("categoryId", "1")
        .field("sellingPrice", "25")
        .field("mrp", "50")
        .field("stockQuantity", "10")
        .attach("image", validPng, "product-a.png");

      expect(createRes.status).toBe(201);
      const prodA = createRes.body.data;
      createdIds.push(prodA.id);
      const firstImageUrl = prodA.image_url;
      const firstThumbUrl = getThumbUrlOrPath(firstImageUrl);
      expect(fs.existsSync(urlToDisk(firstImageUrl))).toBe(true);
      expect(fs.existsSync(urlToDisk(firstThumbUrl))).toBe(true);

      // 2. Create Product B referencing the exact same image URL
      const prodB = await createTestProduct({
        sellerId: approvedSellerId,
        name: "Image Lifecycle Shared Product B"
      });
      await pool.execute("UPDATE products SET image_url = ? WHERE id = ?", [firstImageUrl, prodB.id]);
      createdIds.push(prodB.id);

      // 3. Replace Product A's image -> shared first image + thumb MUST NOT be deleted
      const replace1Res = await request(app)
        .put(`/api/sellers/products/${prodA.id}`)
        .set("Authorization", `Bearer ${approvedSellerToken}`)
        .field("name", "Image Lifecycle Product A Updated")
        .attach("image", validPng, "product-a-v2.png");

      expect(replace1Res.status).toBe(200);
      const secondImageUrl = replace1Res.body.data.image_url;
      const secondThumbUrl = getThumbUrlOrPath(secondImageUrl);
      expect(secondImageUrl).not.toBe(firstImageUrl);
      expect(fs.existsSync(urlToDisk(firstImageUrl))).toBe(true);
      expect(fs.existsSync(urlToDisk(firstThumbUrl))).toBe(true);
      expect(fs.existsSync(urlToDisk(secondImageUrl))).toBe(true);
      expect(fs.existsSync(urlToDisk(secondThumbUrl))).toBe(true);

      // 4. Replace Product A's second image (unreferenced elsewhere) -> BOTH secondImageUrl AND secondThumbUrl MUST be deleted
      const replace2Res = await request(app)
        .put(`/api/sellers/products/${prodA.id}`)
        .set("Authorization", `Bearer ${approvedSellerToken}`)
        .field("name", "Image Lifecycle Product A Final")
        .attach("image", validPng, "product-a-v3.png");

      expect(replace2Res.status).toBe(200);
      const thirdImageUrl = replace2Res.body.data.image_url;
      expect(fs.existsSync(urlToDisk(secondImageUrl))).toBe(false);
      expect(fs.existsSync(urlToDisk(secondThumbUrl))).toBe(false);
      expect(fs.existsSync(urlToDisk(thirdImageUrl))).toBe(true);

      deleteUploadedImagePair(firstImageUrl);
      deleteUploadedImagePair(thirdImageUrl);
    } finally {
      await cleanTestData([], createdIds, [], []);
    }
  });
});
