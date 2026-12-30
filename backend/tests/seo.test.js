const request = require("supertest");
const app = require("../app");

describe("SEO & SPA 404 Route Handling Integration Tests", () => {
  describe("GET /robots.txt", () => {
    it("should return HTTP 200 text/plain with Sitemap location, public uploads access, and Disallow rules", async () => {
      const res = await request(app).get("/robots.txt");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/text\/plain/);
      expect(res.text).toContain("User-agent: *");
      expect(res.text).toContain("Allow: /uploads/");
      expect(res.text).toContain("User-agent: OAI-SearchBot");
      expect(res.text).toContain("Disallow: /admin");
      expect(res.text).toContain("Disallow: /api/");
      expect(res.text).toContain("Disallow: /private/");
      expect(res.text).toContain("Disallow: /reports/");
      expect(res.text).toContain("Sitemap: https://bylot.in/sitemap.xml");
    });
  });

  describe("GET /sitemap.xml and partition endpoints", () => {
    it("should return master sitemap index XML", async () => {
      const res = await request(app).get("/sitemap.xml");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/application\/xml/);
      expect(res.text).toContain("<sitemapindex");
      expect(res.text).toContain("sitemap-pages.xml");
      expect(res.text).toContain("sitemap-categories.xml");
      expect(res.text).toContain("sitemap-locations.xml");
      expect(res.text).toContain("sitemap-products-1.xml");
    });

    it("should return pages sitemap XML", async () => {
      const res = await request(app).get("/sitemap-pages.xml");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/application\/xml/);
      expect(res.text).toContain("<urlset");
      expect(res.text).toContain("https://bylot.in/about");
    });

    it("should return categories sitemap XML", async () => {
      const res = await request(app).get("/sitemap-categories.xml");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/application\/xml/);
      expect(res.text).toContain("<urlset");
      expect(res.text).toContain("https://bylot.in/category/");
    });

    it("should return locations sitemap XML", async () => {
      const res = await request(app).get("/sitemap-locations.xml");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/application\/xml/);
      expect(res.text).toContain("<urlset");
      expect(res.text).toContain("https://bylot.in/location/chennai");
    });

    it("should return product sitemap partition XML", async () => {
      const res = await request(app).get("/sitemap-products-1.xml");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toMatch(/application\/xml/);
      expect(res.text).toContain("<urlset");
    });
  });

  describe("SPA Route 404 vs 200 HTTP status code responses", () => {
    it("should return HTTP 404 for non-existent product", async () => {
      const res = await request(app).get("/product/99999999");
      expect(res.status).toBe(404);
      expect(res.text).toContain("Product Not Found | Bylot");
      expect(res.text).toContain('name="robots" content="noindex, nofollow"');
    });

    it("should return HTTP 404 for invalid category", async () => {
      const res = await request(app).get("/category/invalid-nonexistent-category-slug");
      expect(res.status).toBe(404);
      expect(res.text).toContain("Category Not Found | Bylot");
      expect(res.text).toContain('name="robots" content="noindex, nofollow"');
    });

    it("should return HTTP 404 for invalid location", async () => {
      const res = await request(app).get("/location/invalid-nonexistent-city");
      expect(res.status).toBe(404);
      expect(res.text).toContain("Location Not Found | Bylot");
      expect(res.text).toContain('name="robots" content="noindex, nofollow"');
    });

    it("should return HTTP 404 for invalid seller", async () => {
      const res = await request(app).get("/seller/99999999");
      expect(res.status).toBe(404);
      expect(res.text).toContain("Seller Profile Not Found | Bylot");
      expect(res.text).toContain('name="robots" content="noindex, nofollow"');
    });

    it("should return HTTP 404 for completely unknown route", async () => {
      const res = await request(app).get("/random-unknown-invalid-route-xyz");
      expect(res.status).toBe(404);
      expect(res.text).toContain("404 Page Not Found | Bylot");
      expect(res.text).toContain('name="robots" content="noindex, nofollow"');
    });

    it("should return HTTP 200 for valid category", async () => {
      const res = await request(app).get("/category/groceries");
      expect(res.status).toBe(200);
      expect(res.text).toContain("Groceries");
    });

    it("should return HTTP 200 for valid Tamil Nadu location", async () => {
      const res = await request(app).get("/location/chennai");
      expect(res.status).toBe(200);
      expect(res.text).toContain("Chennai");
    });

    it("should return HTTP 503 rather than 404 when database fails during product SEO lookup", async () => {
      const { pool } = require("../config/db");
      const originalQuery = pool.query;
      pool.query = jest.fn().mockRejectedValueOnce(new Error("ECONNREFUSED: Database connection lost"));
      try {
        const res = await request(app).get("/product/12345");
        expect(res.status).toBe(503);
        expect(res.text).toContain("Service Temporarily Unavailable | Bylot");
        expect(res.text).toContain('name="robots" content="noindex, nofollow"');
      } finally {
        pool.query = originalQuery;
      }
    });

    it("should return HTTP 503 rather than 404 when database fails during category SEO lookup", async () => {
      const { pool } = require("../config/db");
      const originalQuery = pool.query;
      pool.query = jest.fn().mockRejectedValueOnce(new Error("ETIMEDOUT: DB query timed out"));
      try {
        const res = await request(app).get("/category/groceries");
        expect(res.status).toBe(503);
        expect(res.text).toContain("Service Temporarily Unavailable | Bylot");
        expect(res.text).toContain('name="robots" content="noindex, nofollow"');
      } finally {
        pool.query = originalQuery;
      }
    });

    it("should return HTTP 404 for deleted product", async () => {
      const { pool } = require("../config/db");
      const originalQuery = pool.query;
      pool.query = jest.fn().mockResolvedValueOnce([[{ id: 999, name: "Old Item", status: "deleted" }]]);
      try {
        const res = await request(app).get("/product/999");
        expect(res.status).toBe(404);
        expect(res.text).toContain("Product No Longer Available | Bylot");
        expect(res.text).toContain('name="robots" content="noindex, nofollow"');
      } finally {
        pool.query = originalQuery;
      }
    });

    it("should serve canonical URL and Schema.org WebSite JSON-LD on homepage", async () => {
      const res = await request(app).get("/");
      expect(res.status).toBe(200);
      expect(res.text).toContain('<link rel="canonical" href="https://bylot.in/"');
      expect(res.text).toContain('"@type":"WebSite"');
      expect(res.text).toContain('"urlTemplate":"https://bylot.in/browse?q={search_term_string}"');
    });

    it("should return noindex for private /admin route", async () => {
      const res = await request(app).get("/admin");
      expect(res.status).toBe(200);
      expect(res.text).toContain('name="robots" content="noindex, follow"');
    });

    it("should serve noindex, follow for expired products and rich schema for active products", async () => {
      const { pool } = require("../config/db");
      const originalQuery = pool.query;
      const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
      const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
      pool.query = jest.fn()
        .mockResolvedValueOnce([[
          {
            id: 555,
            name: "Expired Milk",
            description: "Near expiry milk",
            selling_price: 30,
            mrp: 50,
            stock_quantity: 2,
            expiry_date: yesterday,
            status: "active"
          }
        ]])
        .mockResolvedValueOnce([[
          {
            id: 556,
            product_item_id: "PRD-556",
            name: "Fresh Filter Coffee",
            description: "Discounted roasted filter coffee",
            selling_price: 90,
            mrp: 150,
            stock_quantity: 5,
            expiry_date: nextWeek,
            status: "active",
            seller_name: "Chennai Roasters",
            category_name: "Beverages"
          }
        ]]);
      try {
        const res = await request(app).get("/product/555");
        expect(res.status).toBe(200);
        expect(res.text).toContain('name="robots" content="noindex, follow"');
        expect(res.text).toContain('name="googlebot" content="noindex, follow"');

        const activeRes = await request(app).get("/product/556");
        expect(activeRes.status).toBe(200);
        expect(activeRes.text).toContain('property="og:type" content="product"');
        expect(activeRes.text).toContain('"@type":"Product"');
        expect(activeRes.text).toContain('"@type":"BreadcrumbList"');
        expect(activeRes.text).toContain(`"priceValidUntil":"${nextWeek}"`);
        expect(activeRes.text).toContain('hreflang="en-IN"');
        expect(activeRes.text).toContain('id="ssr-seo-shell"');
        expect(activeRes.text).toContain("Fresh Filter Coffee");
      } finally {
        pool.query = originalQuery;
      }
    });

    it("should return HTTP 404 for invalid category under a valid Tamil Nadu city and HTTP 200 for valid combo", async () => {
      const invalidCombo = await request(app).get("/location/chennai/nonexistent-category-xyz");
      expect(invalidCombo.status).toBe(404);
      expect(invalidCombo.text).toContain('name="robots" content="noindex, nofollow"');

      const validCombo = await request(app).get("/location/chennai/dairy");
      expect(validCombo.status).toBe(200);
      expect(validCombo.text).toContain("Discounted Dairy in Chennai");
    });

    it("should render semantic SSR body shell and verified BYLOT Organization schema on homepage", async () => {
      const res = await request(app).get("/");
      expect(res.status).toBe(200);
      expect(res.text).toContain('id="ssr-seo-shell"');
      expect(res.text).toContain("<h1>");
      expect(res.text).toContain('"@type":"Organization"');
      expect(res.text).toContain('"name":"BYLOT"');
      expect(res.text).not.toContain("twitter.com/bylot_in");
    });
  });
});
