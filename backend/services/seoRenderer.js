const { pool } = require("../config/db");
const env = require("../config/env");

const BASE_URL = env.siteUrl;
const DEFAULT_IMAGE = `${BASE_URL}/og-image.png`;

const VALID_CITIES = [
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
const VALID_STATIC_PAGES = [
  "/",
  "/browse",
  "/about",
  "/contact",
  "/feedback",
  "/faq",
  "/terms",
  "/privacy"
];
const AUTH_MEMBER_PAGES = [
  "/login",
  "/register",
  "/reset-password",
  "/verify-email",
  "/sell",
  "/profile",
  "/admin",
  "/seller/orders"
];

function slugToTitle(slug = "") {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Validate path and generate appropriate HTTP status code, meta tags, and JSON-LD
 */
async function validateAndGetPageSeo(reqPath, query = {}) {
  const cleanPath = (reqPath.replace(/\/+$/, "") || "/").toLowerCase();

  // 1. Homepage
  if (cleanPath === "/") {
    return {
      status: 200,
      type: "website",
      title: "BYLOT – Discover Local Products, Exclusive Deals & Everyday Discounts",
      description: "BYLOT connects buyers and sellers through a location-based platform in Tamil Nadu. Discover discounted groceries, milk, eggs, bread, bakery, vegetables, and near-expiry products nearby.",
      canonical: `${BASE_URL}/`,
      image: DEFAULT_IMAGE,
      robots: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",
      ssrHeading: "Discover Local Products, Exclusive Deals and Everyday Discounts.",
      ssrHighlights: [
        "BYLOT connects buyers and sellers through a location-based platform.",
        "Discover products at attractive prices, explore special offers and discounts, or list your own products to reach customers nearby.",
        "Direct buyer-to-seller store discovery across Chennai, Coimbatore, Madurai, Trichy, Salem, and Tamil Nadu within 1–35 km."
      ],
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          "@id": `${BASE_URL}/#website`,
          name: "BYLOT",
          alternateName: ["Bylot", "Bylot Marketplace"],
          url: BASE_URL,
          inLanguage: "en-IN",
          publisher: { "@id": `${BASE_URL}/#organization` },
          potentialAction: {
            "@type": "SearchAction",
            target: {
              "@type": "EntryPoint",
              urlTemplate: `${BASE_URL}/browse?q={search_term_string}`
            },
            "query-input": "required name=search_term_string"
          }
        },
        {
          "@context": "https://schema.org",
          "@type": "Organization",
          "@id": `${BASE_URL}/#organization`,
          name: "BYLOT",
          alternateName: ["Bylot", "Bylot Marketplace", "Bylot India", "Bylot Tamil Nadu"],
          url: BASE_URL,
          logo: `${BASE_URL}/bylot-logo.png`,
          description: "BYLOT is Tamil Nadu's hyperlocal marketplace connecting buyers with neighborhood shops offering discounted groceries, dairy, bakery, and near-expiry essentials.",
          founder: { "@type": "Person", name: "Nagarjuna B V" },
          areaServed: { "@type": "State", name: "Tamil Nadu" }
        }
      ]
    };
  }

  // 2. Browse / Search
  if (cleanPath === "/browse") {
    const hasSearchOrFilter = Object.keys(query).length > 0;
    return {
      status: 200,
      title: "Browse Discounted & Near-Expiry Deals | Bylot Marketplace",
      description: "Explore all active discounts, surplus food, daily essentials, and near-expiry deals near you on Bylot.",
      canonical: `${BASE_URL}/browse`,
      image: DEFAULT_IMAGE,
      robots: hasSearchOrFilter ? "noindex, follow" : "index, follow",
      jsonLd: null
    };
  }

  // 3. Static public pages
  if (VALID_STATIC_PAGES.includes(cleanPath)) {
    const titleMap = {
      "/about": "About Us – India's Hyperlocal Discount Marketplace | Bylot",
      "/contact": "Contact Us – Customer Support & Partnerships | Bylot",
      "/feedback": "Feedback & Report a Problem | Bylot Marketplace",
      "/faq": "Frequently Asked Questions | Bylot Marketplace",
      "/terms": "Terms & Conditions | Bylot",
      "/privacy": "Privacy Policy & Data Security | Bylot"
    };
    return {
      status: 200,
      title: titleMap[cleanPath] || `Bylot – ${slugToTitle(cleanPath.slice(1))}`,
      description: cleanPath === "/terms"
        ? "Read the Terms & Conditions governing the use of Bylot, a hyperlocal marketplace connecting buyers and sellers."
        : `Official ${cleanPath.slice(1)} information page for Bylot marketplace.`,
      canonical: `${BASE_URL}${cleanPath}`,
      image: DEFAULT_IMAGE,
      robots: "index, follow",
      jsonLd: null
    };
  }

  // 4. Auth & Member private pages
  if (AUTH_MEMBER_PAGES.includes(cleanPath) || cleanPath.startsWith("/edit-item/")) {
    return {
      status: 200,
      title: `Bylot Account – ${slugToTitle(cleanPath.replace(/^\//, ""))}`,
      description: "Secure Bylot user portal.",
      canonical: `${BASE_URL}${cleanPath}`,
      image: DEFAULT_IMAGE,
      robots: "noindex, follow",
      jsonLd: null
    };
  }

  // 5. Product Page: /product/:id
  const productMatch = cleanPath.match(/^\/product\/([^/]+)$/);
  if (productMatch) {
    const rawId = productMatch[1];
    let rows;
    try {
      const isNum = /^\d+$/.test(rawId);
      [rows] = await pool.query(
        `SELECT p.id, p.product_item_id, p.name, p.description, p.mrp, p.selling_price, p.stock_quantity,
                p.expiry_date, p.status, p.image_url, s.business_name AS seller_name, c.name AS category_name
         FROM products p
         LEFT JOIN sellers s ON s.id = p.seller_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE ${isNum ? "p.id = ? OR p.product_item_id = ?" : "p.product_item_id = ?"}
         LIMIT 1`,
        isNum ? [Number(rawId), rawId] : [rawId]
      );
    } catch (err) {
      console.warn("[SEO] Product DB lookup failure:", err.message);
      return {
        status: 503,
        title: "Service Temporarily Unavailable | Bylot",
        description: "Database service is temporarily unavailable. Please try again shortly.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }

    const product = rows[0];

    if (!product) {
      return {
        status: 404,
        title: "Product Not Found | Bylot",
        description: "The requested product does not exist or has been removed from Bylot.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }

    if (product.status === "deleted") {
      return {
        status: 404,
        title: "Product No Longer Available | Bylot",
        description: "This product listing was removed or deleted by the seller.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }

    if (product.status === "blocked" || product.status === "inactive" || product.status === "draft") {
      return {
        status: 404,
        title: "Product Unavailable | Bylot",
        description: "This product listing is currently inactive or unavailable.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }

    const price = Number(product.selling_price || 0);
    const mrp = Number(product.mrp || 0);
    const isExpired = product.expiry_date && new Date(product.expiry_date) < new Date();
    const isAvailable = (product.status === "active" || product.status === "available") && !isExpired;
    const validUntil = product.expiry_date
      ? new Date(product.expiry_date).toISOString().split("T")[0]
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    const title = `${product.name} – ₹${price} | Bylot`;
    const description = `Buy ${product.name} at ₹${price}${mrp ? ` (MRP ₹${mrp})` : ""} on Bylot. ${product.description ? product.description.slice(0, 140) : "Fresh surplus and near-expiry deals verified on Bylot."}`;
    const image = product.image_url ? (product.image_url.startsWith("http") ? product.image_url : `${BASE_URL}${product.image_url}`) : DEFAULT_IMAGE;
    const canonicalUrl = `${BASE_URL}/product/${product.id}`;

    const offerObj = {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "INR",
      price: String(price),
      priceValidUntil: validUntil,
      itemCondition: "https://schema.org/NewCondition",
      availability: (!isExpired && (product.status === "active" || product.status === "available") && product.stock_quantity > 0)
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      seller: {
        "@type": "LocalBusiness",
        name: product.seller_name || "Bylot Local Seller"
      }
    };

    const productJsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: product.description || description,
      image: [image],
      sku: String(product.product_item_id || product.id),
      category: product.category_name || "Groceries",
      offers: offerObj
    };

    if (product.seller_name) {
      productJsonLd.brand = {
        "@type": "Brand",
        name: product.seller_name
      };
    }

    const breadcrumbJsonLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
        { "@type": "ListItem", position: 2, name: product.category_name || "Deals", item: `${BASE_URL}/browse` },
        { "@type": "ListItem", position: 3, name: product.name, item: canonicalUrl }
      ]
    };

    return {
      status: 200,
      type: "product",
      title,
      description,
      canonical: canonicalUrl,
      image,
      robots: isAvailable
        ? "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1"
        : "noindex, follow",
      ssrHeading: product.name,
      ssrHighlights: [
        `Selling Price: ₹${price}${mrp ? ` (MRP ₹${mrp})` : ""}`,
        `Category: ${product.category_name || "Groceries"} · Item ID: ${product.product_item_id || product.id}`,
        `Seller: ${product.seller_name || "Bylot Local Seller"} · Valid until: ${validUntil}`
      ],
      jsonLd: [productJsonLd, breadcrumbJsonLd]
    };
  }

  // 6. Category Page: /category/:slug
  const categoryMatch = cleanPath.match(/^\/category\/([^/]+)$/);
  if (categoryMatch) {
    const slug = categoryMatch[1];
    let cat;
    try {
      const [rows] = await pool.query(
        "SELECT id, name, slug, description FROM categories WHERE slug = ? AND is_active = 1 LIMIT 1",
        [slug]
      );
      cat = rows[0];
    } catch (err) {
      console.warn("[SEO] Category DB lookup failure:", err.message);
      return {
        status: 503,
        title: "Service Temporarily Unavailable | Bylot",
        description: "Database service is temporarily unavailable. Please try again shortly.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }

    if (!cat && FALLBACK_CATEGORY_SLUGS.includes(slug)) {
      cat = { name: slugToTitle(slug), slug, description: `${slugToTitle(slug)} deals` };
    }

    if (!cat) {
      return {
        status: 404,
        title: "Category Not Found | Bylot",
        description: "The requested product category does not exist.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }

    const title = `${cat.name} Deals & Near-Expiry Items | Save Up to 70% | Bylot`;
    const description = `Find discounted ${cat.name.toLowerCase()}, surplus stock, and near-expiry essentials from local stores on Bylot.`;
    const canonicalUrl = `${BASE_URL}/category/${cat.slug}`;

      return {
        status: 200,
        title,
        description,
        canonical: canonicalUrl,
        image: DEFAULT_IMAGE,
        robots: "index, follow",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Categories", item: `${BASE_URL}/browse` },
            { "@type": "ListItem", position: 3, name: cat.name, item: canonicalUrl }
          ]
        }
      };
  }

  // 7. Location Page: /location/:city or /location/:city/:category
  const locationMatch = cleanPath.match(/^\/location\/([^/]+)(?:\/([^/]+))?$/);
  if (locationMatch) {
    const citySlug = locationMatch[1];
    const catSlug = locationMatch[2];
    const isValidCat = !catSlug || FALLBACK_CATEGORY_SLUGS.includes(catSlug);

    if (VALID_CITIES.includes(citySlug) && isValidCat) {
      const cleanCity = slugToTitle(citySlug);
      const cleanCat = catSlug ? slugToTitle(catSlug) : "";
      const canonicalUrl = `${BASE_URL}/location/${citySlug}${catSlug ? `/${catSlug}` : ""}`;

      const title = cleanCat
        ? `Discounted ${cleanCat} in ${cleanCity} | Near-Expiry Deals | Bylot`
        : `Discounted Groceries & Near-Expiry Stores in ${cleanCity} | Bylot`;

      const description = cleanCat
        ? `Shop discounted ${cleanCat.toLowerCase()} and surplus items near you in ${cleanCity}. Save up to 70% off MRP from local sellers.`
        : `Discover surplus groceries, near-expiry food items, and daily essentials at up to 70% off from local shops in ${cleanCity}.`;

      return {
        status: 200,
        title,
        description,
        canonical: canonicalUrl,
        image: DEFAULT_IMAGE,
        robots: "index, follow",
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Locations", item: `${BASE_URL}/browse` },
              { "@type": "ListItem", position: 3, name: cleanCity, item: `${BASE_URL}/location/${citySlug}` }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            name: `Bylot ${cleanCity} Hyperlocal Marketplace`,
            description: `Hyperlocal discount and near-expiry marketplace connecting local stores and consumers in ${cleanCity}.`,
            url: canonicalUrl,
            address: {
              "@type": "PostalAddress",
              addressLocality: cleanCity,
              addressRegion: "Tamil Nadu",
              addressCountry: "IN"
            }
          }
        ]
      };
    } else {
      return {
        status: 404,
        title: "Location Not Found | Bylot",
        description: "The requested hyperlocal location is not supported on Bylot.",
        canonical: `${BASE_URL}${cleanPath}`,
        image: DEFAULT_IMAGE,
        robots: "noindex, nofollow",
        jsonLd: null
      };
    }
  }

  // 8. Seller Page: /seller/:id
  const sellerMatch = cleanPath.match(/^\/seller\/([^/]+)$/);
  if (sellerMatch) {
    const rawId = sellerMatch[1];
    if (/^\d+$/.test(rawId)) {
      let seller;
      try {
        const [rows] = await pool.query(
          "SELECT id, business_name, city, approval_status, status FROM sellers WHERE id = ? AND approval_status = 'approved' AND status = 'active' LIMIT 1",
          [Number(rawId)]
        );
        seller = rows[0];
      } catch (err) {
        console.warn("[SEO] Seller DB lookup failure:", err.message);
        return {
          status: 503,
          title: "Service Temporarily Unavailable | Bylot",
          description: "Database service is temporarily unavailable. Please try again shortly.",
          canonical: `${BASE_URL}${cleanPath}`,
          image: DEFAULT_IMAGE,
          robots: "noindex, nofollow",
          jsonLd: null
        };
      }

      if (!seller) {
        return {
          status: 404,
          title: "Seller Profile Not Found | Bylot",
          description: "The requested seller storefront does not exist or is currently inactive.",
          canonical: `${BASE_URL}${cleanPath}`,
          image: DEFAULT_IMAGE,
          robots: "noindex, nofollow",
          jsonLd: null
        };
      }

      const title = `${seller.business_name} – Store Deals & Near-Expiry Goods in ${seller.city || "India"} | Bylot`;
      const description = `Shop near-expiry products, fresh produce, and discounted groceries directly from ${seller.business_name} in ${seller.city || "India"} on Bylot.`;
      const canonicalUrl = `${BASE_URL}/seller/${seller.id}`;

      return {
        status: 200,
        title,
        description,
        canonical: canonicalUrl,
        image: DEFAULT_IMAGE,
        robots: "index, follow",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "LocalBusiness",
          name: seller.business_name,
          description,
          url: canonicalUrl,
          address: {
            "@type": "PostalAddress",
            addressLocality: seller.city || "India",
            addressCountry: "IN"
          }
        }
      };
    }

    return {
      status: 404,
      title: "Seller Profile Not Found | Bylot",
      description: "The requested seller storefront does not exist.",
      canonical: `${BASE_URL}${cleanPath}`,
      image: DEFAULT_IMAGE,
      robots: "noindex, nofollow",
      jsonLd: null
    };
  }

  // 9. Completely Unknown Route
  return {
    status: 404,
    title: "404 Page Not Found | Bylot",
    description: "The page you are looking for does not exist on Bylot.",
    canonical: `${BASE_URL}${cleanPath}`,
    image: DEFAULT_IMAGE,
    robots: "noindex, nofollow",
    jsonLd: null
  };
}

/**
 * Replace placeholders in dist/index.html string with dynamic page SEO metadata
 */
function renderHtmlWithSeo(htmlTemplate, seoOptions) {
  if (!htmlTemplate || typeof htmlTemplate !== "string") return "";

  let html = htmlTemplate;

  // Title
  if (seoOptions.title) {
    html = html.replace(/<title>.*?<\/title>/i, `<title>${escapeHtml(seoOptions.title)}</title>`);
  }

  // Description
  if (seoOptions.description) {
    html = html.replace(
      /<meta\s+name="description"\s+content=".*?"\s*\/?>/i,
      `<meta name="description" content="${escapeHtml(seoOptions.description)}" />`
    );
  }

  // Robots & Googlebot
  if (seoOptions.robots) {
    html = html.replace(
      /<meta\s+name="robots"\s+content=".*?"\s*\/?>/i,
      `<meta name="robots" content="${escapeHtml(seoOptions.robots)}" />`
    );
    html = html.replace(
      /<meta\s+name="googlebot"\s+content=".*?"\s*\/?>/i,
      `<meta name="googlebot" content="${escapeHtml(seoOptions.robots)}" />`
    );
  }

  // Canonical & Hreflang
  if (seoOptions.canonical) {
    html = html.replace(
      /<link\s+rel="canonical"\s+href=".*?"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtml(seoOptions.canonical)}" />`
    );
    html = html.replace(
      /<link\s+rel="alternate"\s+hreflang="en-IN"\s+href=".*?"\s*\/?>/i,
      `<link rel="alternate" hreflang="en-IN" href="${escapeHtml(seoOptions.canonical)}" />`
    );
    html = html.replace(
      /<link\s+rel="alternate"\s+hreflang="x-default"\s+href=".*?"\s*\/?>/i,
      `<link rel="alternate" hreflang="x-default" href="${escapeHtml(seoOptions.canonical)}" />`
    );
  }

  // Open Graph Type / Title / Description / Image / URL
  if (seoOptions.type) {
    html = html.replace(
      /<meta\s+property="og:type"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:type" content="${escapeHtml(seoOptions.type)}" />`
    );
  }

  if (seoOptions.title) {
    html = html.replace(
      /<meta\s+property="og:title"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtml(seoOptions.title)}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image:alt"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:image:alt" content="${escapeHtml(seoOptions.title)}" />`
    );
  }

  if (seoOptions.description) {
    html = html.replace(
      /<meta\s+property="og:description"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtml(seoOptions.description)}" />`
    );
  }

  if (seoOptions.image) {
    html = html.replace(
      /<meta\s+property="og:image"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:image" content="${escapeHtml(seoOptions.image)}" />`
    );
  }

  if (seoOptions.canonical) {
    html = html.replace(
      /<meta\s+property="og:url"\s+content=".*?"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtml(seoOptions.canonical)}" />`
    );
  }

  // Twitter Card
  if (seoOptions.title) {
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content=".*?"\s*\/?>/i,
      `<meta name="twitter:title" content="${escapeHtml(seoOptions.title)}" />`
    );
  }

  if (seoOptions.description) {
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content=".*?"\s*\/?>/i,
      `<meta name="twitter:description" content="${escapeHtml(seoOptions.description)}" />`
    );
  }

  if (seoOptions.image) {
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content=".*?"\s*\/?>/i,
      `<meta name="twitter:image" content="${escapeHtml(seoOptions.image)}" />`
    );
  }

  if (seoOptions.title) {
    html = html.replace(
      /<meta\s+name="twitter:image:alt"\s+content=".*?"\s*\/?>/i,
      `<meta name="twitter:image:alt" content="${escapeHtml(seoOptions.title)}" />`
    );
  }

  // Inject dynamic JSON-LD if present
  if (seoOptions.jsonLd) {
    const jsonLdStr = JSON.stringify(seoOptions.jsonLd);
    const jsonLdScript = `<script type="application/ld+json" id="ssr-jsonld">${jsonLdStr}</script>`;
    html = html.replace("</head>", `  ${jsonLdScript}\n</head>`);
  }

  // Inject meaningful semantic HTML inside #root so non-JS crawlers and first-pass bots
  // receive heading, description, key facts, and internal navigation links immediately.
  // React 19 createRoot().render() cleanly replaces this placeholder on mount.
  const isErrorOrPrivate = seoOptions.robots === "noindex, nofollow" || seoOptions.description === "Secure Bylot user portal.";
  if (!isErrorOrPrivate) {
    const ssrHtml = buildSsrFallbackBody(seoOptions);
    if (ssrHtml) {
      html = html.replace(/<div\s+id=["']?root["']?\s*><\/div>/i, () => `<div id="root">${ssrHtml}</div>`);
    }
  }

  return html;
}

function buildSsrFallbackBody(seoOptions = {}) {
  const heading = escapeHtml(seoOptions.ssrHeading || seoOptions.title || "BYLOT Hyperlocal Marketplace");
  const desc = escapeHtml(seoOptions.description || "");
  const highlights = Array.isArray(seoOptions.ssrHighlights) ? seoOptions.ssrHighlights : [];
  const listItems = highlights
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join("");
  const cityLinks = VALID_CITIES
    .map((city) => `<a href="/location/${city}">${escapeHtml(slugToTitle(city))}</a>`)
    .join(" · ");
  const categoryLinks = FALLBACK_CATEGORY_SLUGS
    .map((cat) => `<a href="/category/${cat}">${escapeHtml(slugToTitle(cat))}</a>`)
    .join(" · ");

  return `<main id="ssr-seo-shell" style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif">`
    + `<header><a href="/">BYLOT</a> · <nav aria-label="Primary"><a href="/browse">Browse Deals</a> · <a href="/about">About</a> · <a href="/faq">FAQ</a> · <a href="/contact">Contact</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></nav></header>`
    + `<h1>${heading}</h1>`
    + (desc ? `<p>${desc}</p>` : "")
    + (listItems ? `<ul>${listItems}</ul>` : "")
    + `<section aria-label="Tamil Nadu Locations"><h2>Tamil Nadu Locations</h2><p>${cityLinks}</p></section>`
    + `<section aria-label="Discount Categories"><h2>Discount Categories</h2><p>${categoryLinks}</p></section>`
    + `</main>`;
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

module.exports = {
  validateAndGetPageSeo,
  renderHtmlWithSeo
};
