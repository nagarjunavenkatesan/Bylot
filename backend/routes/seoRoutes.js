const express = require("express");
const router = express.Router();
const { pool } = require("../config/db");
const env = require("../config/env");

const BASE_URL = env.siteUrl;
const ITEMS_PER_PRODUCT_SITEMAP = 2500;

const STATIC_PAGES = [
  { loc: "/", priority: "1.0", changefreq: "daily" },
  { loc: "/browse", priority: "0.9", changefreq: "hourly" },
  { loc: "/about", priority: "0.6", changefreq: "monthly" },
  { loc: "/contact", priority: "0.6", changefreq: "monthly" },
  { loc: "/feedback", priority: "0.6", changefreq: "monthly" },
  { loc: "/faq", priority: "0.7", changefreq: "weekly" },
  { loc: "/terms", priority: "0.4", changefreq: "monthly" },
  { loc: "/privacy", priority: "0.4", changefreq: "monthly" },
];

const FALLBACK_CATEGORY_SLUGS = [
  "groceries",
  "daily-essentials",
  "near-expiry",
  "discount-products",
  "dairy",
  "vegetables",
  "fruits",
  "bakery",
  "untouched-food",
  "corporate-clearance"
];

const FALLBACK_LOCATION_SLUGS = [
  "chennai",
  "coimbatore",
  "madurai",
  "trichy",
  "salem",
  "tirunelveli",
  "erode",
  "vellore",
  "thanjavur",
  "thoothukudi"
];

// ── Master Sitemap Index (/sitemap.xml) ──────────────────────────────────
router.get("/sitemap.xml", async (req, res) => {
  try {
    const [countRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM products WHERE status IN ('active', 'available') AND (expiry_date IS NULL OR expiry_date >= CURDATE())"
    );
    const totalProducts = countRows[0]?.total || 0;
    const productPartitions = Math.max(1, Math.ceil(totalProducts / ITEMS_PER_PRODUCT_SITEMAP));

    let productSitemapsXml = "";
    for (let p = 1; p <= productPartitions; p++) {
      productSitemapsXml += `  <sitemap>\n    <loc>${BASE_URL}/sitemap-products-${p}.xml</loc>\n  </sitemap>\n`;
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${BASE_URL}/sitemap-pages.xml</loc>
  </sitemap>
  <sitemap>
    <loc>${BASE_URL}/sitemap-categories.xml</loc>
  </sitemap>
  <sitemap>
    <loc>${BASE_URL}/sitemap-locations.xml</loc>
  </sitemap>
${productSitemapsXml}</sitemapindex>`;

    res.header("Content-Type", "application/xml");
    res.header("Cache-Control", "public, max-age=3600");
    res.send(xml);
  } catch (err) {
    console.error("Sitemap index generation failed:", err.message);
    res.status(500).header("Content-Type", "application/xml").send('<?xml version="1.0" encoding="UTF-8"?><error>Error generating sitemap index</error>');
  }
});

function escapeXml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ── Pages Sitemap (/sitemap-pages.xml) ───────────────────────────────────
router.get("/sitemap-pages.xml", (req, res) => {
  const today = new Date().toISOString().split("T")[0];
  const urls = STATIC_PAGES.map((p) => {
    return `  <url>\n    <loc>${BASE_URL}${p.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`;
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
  res.header("Content-Type", "application/xml");
  res.header("Cache-Control", "public, max-age=86400");
  res.send(xml);
});

// ── Categories Sitemap (/sitemap-categories.xml) ─────────────────────────
router.get("/sitemap-categories.xml", async (req, res) => {
  try {
    let categoryEntries = FALLBACK_CATEGORY_SLUGS.map(s => ({ slug: s, updated_at: null }));
    const [rows] = await pool.query("SELECT slug, updated_at FROM categories WHERE is_active = 1 ORDER BY id ASC");
    if (rows && rows.length > 0) {
      categoryEntries = rows;
    }

    const urls = categoryEntries.map((cat) => {
      const lastmodTag = cat.updated_at ? `\n    <lastmod>${new Date(cat.updated_at).toISOString().split("T")[0]}</lastmod>` : "";
      return `  <url>\n    <loc>${BASE_URL}/category/${cat.slug}</loc>${lastmodTag}\n    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>`;
    }).join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    res.header("Content-Type", "application/xml");
    res.header("Cache-Control", "public, max-age=86400");
    res.send(xml);
  } catch (err) {
    console.error("Categories sitemap generation failed:", err.message);
    res.status(500).header("Content-Type", "application/xml").send('<?xml version="1.0" encoding="UTF-8"?><error>Error generating categories sitemap</error>');
  }
});

// ── Locations Sitemap (/sitemap-locations.xml) ──────────────────────────
router.get("/sitemap-locations.xml", async (req, res) => {
  const today = new Date().toISOString().split("T")[0];
  const urlMap = new Map();

  for (const city of FALLBACK_LOCATION_SLUGS) {
    urlMap.set(`/location/${city}`, { loc: `${BASE_URL}/location/${city}`, lastmod: today, priority: "0.8" });
  }

  // Only include /location/:city/:category URLs that currently have active listings in DB (zero empty thin pages)
  try {
    const [comboRows] = await pool.query(
      `SELECT LOWER(p.city) AS city, c.slug AS category_slug, MAX(COALESCE(p.updated_at, p.created_at)) AS lastmod
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.status IN ('active', 'available')
         AND (p.expiry_date IS NULL OR p.expiry_date >= CURDATE())
         AND p.city IS NOT NULL AND p.city <> ''
         AND c.is_active = 1
       GROUP BY LOWER(p.city), c.slug`
    );
    for (const row of comboRows || []) {
      const citySlug = String(row.city || "").trim().toLowerCase();
      const catSlug = String(row.category_slug || "").trim().toLowerCase();
      if (FALLBACK_LOCATION_SLUGS.includes(citySlug) && FALLBACK_CATEGORY_SLUGS.includes(catSlug)) {
        const lastmod = row.lastmod ? new Date(row.lastmod).toISOString().split("T")[0] : today;
        const pathKey = `/location/${citySlug}/${catSlug}`;
        urlMap.set(pathKey, { loc: `${BASE_URL}${pathKey}`, lastmod, priority: "0.7" });
      }
    }
  } catch (err) {
    console.warn("[SEO] Location-category sitemap query fallback:", err.message);
  }

  const urls = Array.from(urlMap.values()).map((entry) => {
    return `  <url>\n    <loc>${entry.loc}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
  res.header("Content-Type", "application/xml");
  res.header("Cache-Control", "public, max-age=86400");
  res.send(xml);
});

// ── Product Sitemap Partitions (/sitemap-products-:partition.xml) ──────
router.get("/sitemap-products-:partition.xml", async (req, res) => {
  try {
    const rawPartition = req.params.partition;
    if (!/^\d+$/.test(rawPartition)) {
      return res.status(404).header("Content-Type", "application/xml").send('<?xml version="1.0" encoding="UTF-8"?><error>Sitemap partition not found</error>');
    }
    const partition = parseInt(rawPartition, 10);
    if (partition < 1) {
      return res.status(404).header("Content-Type", "application/xml").send('<?xml version="1.0" encoding="UTF-8"?><error>Sitemap partition not found</error>');
    }

    const [countRows] = await pool.query(
      "SELECT COUNT(*) AS total FROM products WHERE status IN ('active', 'available') AND (expiry_date IS NULL OR expiry_date >= CURDATE())"
    );
    const totalProducts = countRows[0]?.total || 0;

    const totalPartitions = Math.max(1, Math.ceil(totalProducts / ITEMS_PER_PRODUCT_SITEMAP));
    if (partition > totalPartitions) {
      return res.status(404).header("Content-Type", "application/xml").send('<?xml version="1.0" encoding="UTF-8"?><error>Sitemap partition not found</error>');
    }

    const offset = (partition - 1) * ITEMS_PER_PRODUCT_SITEMAP;
    const [rows] = await pool.query(
      `SELECT id, name, image_url, updated_at, created_at
       FROM products
       WHERE status IN ('active', 'available')
         AND (expiry_date IS NULL OR expiry_date >= CURDATE())
       ORDER BY id ASC
       LIMIT ? OFFSET ?`,
      [ITEMS_PER_PRODUCT_SITEMAP, offset]
    );
    const productUrls = (rows || []).map((row) => {
      const date = row.updated_at || row.created_at;
      const lastmodTag = date ? `\n    <lastmod>${new Date(date).toISOString().split("T")[0]}</lastmod>` : "";
      let imageTag = "";
      if (row.image_url && typeof row.image_url === "string" && row.image_url.trim()) {
        const rawImg = row.image_url.trim();
        const absImg = rawImg.startsWith("http") ? rawImg : `${BASE_URL}${rawImg.startsWith("/") ? "" : "/"}${rawImg}`;
        const safeCaption = escapeXml(row.name || "BYLOT discounted product");
        imageTag = `\n    <image:image>\n      <image:loc>${escapeXml(absImg)}</image:loc>\n      <image:title>${safeCaption}</image:title>\n    </image:image>`;
      }
      return `  <url>\n    <loc>${BASE_URL}/product/${row.id}</loc>${lastmodTag}${imageTag}\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`;
    });

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${productUrls.join("\n")}\n</urlset>`;
    res.header("Content-Type", "application/xml");
    res.header("Cache-Control", "public, max-age=3600");
    res.send(xml);
  } catch (err) {
    console.error("Product sitemap partition error:", err.message);
    res.status(500).header("Content-Type", "application/xml").send('<?xml version="1.0" encoding="UTF-8"?><error>Error generating product sitemap partition</error>');
  }
});

// ── Robots.txt ─────────────────────────────────────────────────────────
router.get("/robots.txt", (req, res) => {
  const robots = `User-agent: *
Allow: /
Allow: /browse
Allow: /category/
Allow: /location/
Allow: /product/
Allow: /seller/
Allow: /uploads/
Allow: /about
Allow: /contact
Allow: /feedback
Allow: /faq
Allow: /terms
Allow: /privacy
Allow: /llms.txt

Disallow: /login
Disallow: /register
Disallow: /reset-password
Disallow: /verify-email
Disallow: /profile
Disallow: /sell
Disallow: /edit-item/
Disallow: /admin
Disallow: /seller/orders
Disallow: /api/
Disallow: /private/
Disallow: /reports/
Disallow: /_vite/
Disallow: /*.map$

# Explicitly permit major search and AI discovery crawlers on public pages & product images
User-agent: OAI-SearchBot
Allow: /
Allow: /uploads/
Allow: /llms.txt
Disallow: /admin
Disallow: /api/
Disallow: /private/
Disallow: /reports/

User-agent: GPTBot
Allow: /
Allow: /uploads/
Allow: /llms.txt
Disallow: /admin
Disallow: /api/
Disallow: /private/
Disallow: /reports/

User-agent: PerplexityBot
Allow: /
Allow: /uploads/
Allow: /llms.txt
Disallow: /admin
Disallow: /api/
Disallow: /private/
Disallow: /reports/

User-agent: ClaudeBot
Allow: /
Allow: /uploads/
Allow: /llms.txt
Disallow: /admin
Disallow: /api/
Disallow: /private/
Disallow: /reports/

User-agent: Google-Extended
Allow: /
Allow: /uploads/
Allow: /llms.txt
Disallow: /admin
Disallow: /api/
Disallow: /private/
Disallow: /reports/

Sitemap: ${BASE_URL}/sitemap.xml
`;
  res.header("Content-Type", "text/plain");
  res.send(robots);
});

module.exports = router;
