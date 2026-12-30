const { pool } = require("../config/db");
const { success } = require("../utils/apiResponse");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { getPagination, buildMeta } = require("../utils/pagination");
const { appCache, invalidateProductCaches } = require("../utils/cache");
const {
  productListSelect,
  PUBLIC_PRODUCT_JOINS,
  PUBLIC_PRODUCT_CONDITION,
  findProductById
} = require("../models/productModel");

function escapeLike(str) {
  if (typeof str !== "string") return "";
  return str.replace(/([%_\\])/g, "\\$1");
}

function sortClause(sort) {
  const sorts = {
    price_asc: "p.selling_price ASC, p.id DESC",
    price_desc: "p.selling_price DESC, p.id DESC",
    discount_desc: "p.discount_percent DESC, p.id DESC",
    expiry_asc: "p.expiry_date IS NULL, p.expiry_date ASC, p.id DESC",
    newest: "p.created_at DESC, p.id DESC"
  };
  return sorts[sort] || sorts.newest;
}

const CACHE_FRESH_TTL_MS = 45 * 1000;
const CACHE_STALE_WINDOW_MS = 90 * 1000;
const SEARCH_CACHE_FRESH_TTL_MS = 30 * 1000;
const SEARCH_CACHE_STALE_WINDOW_MS = 60 * 1000;
const PUBLIC_PRODUCT_CACHE_HEADER = "public, max-age=30, stale-while-revalidate=60";

// Singleflight in-memory request coalescing map: cacheKey -> in-flight Promise
const inFlightRequests = new Map();

function coalesce(key, asyncFn) {
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = Promise.resolve()
    .then(asyncFn)
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}

function buildListCacheKey(prefix, query = {}) {
  const keys = [
    "page",
    "limit",
    "cursor",
    "afterId",
    "categoryId",
    "category",
    "city",
    "sellerId",
    "minPrice",
    "maxPrice",
    "type",
    "q",
    "sort",
    "days"
  ];
  const normalized = {};
  for (const k of keys) {
    if (query[k] !== undefined && query[k] !== "") {
      normalized[k] = Array.isArray(query[k]) ? query[k][0] : query[k];
    }
  }
  return `${prefix}_${JSON.stringify(normalized)}`;
}

function clearHotCache() {
  invalidateProductCaches();
}

/**
 * Hydrates ordered product IDs via primary-key IN (...) join and restores exact Phase 1 order.
 */
async function hydrateProductsByIds(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return [];
  const detailSql = `
    SELECT ${productListSelect}
    ${PUBLIC_PRODUCT_JOINS}
    WHERE p.id IN (?) AND ${PUBLIC_PRODUCT_CONDITION}
  `;
  const [hydratedRows] = await pool.query(detailSql, [orderedIds]);
  const byId = new Map(hydratedRows.map((row) => [row.id, row]));
  return orderedIds.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Two-phase listing query:
 * 1) Select only the page of product IDs from `products` using covering indexes (LIMIT limit+1).
 * 2) Hydrate seller/category fields only for those IDs via WHERE p.id IN (...) and restore exact order.
 * Never runs an exact COUNT(*) on the hot path; derives `hasMore` and uses 60s cached/approximate totals.
 */
async function fetchTwoPhaseRows(whereClause, params, orderBy, safeLimit, safeOffset) {
  const targetCount = safeLimit + 1;
  const collected = [];
  let dbOffset = safeOffset;
  const batchSize = targetCount;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const remainingNeeded = targetCount - collected.length;
    const queryLimit = Math.max(remainingNeeded, attempt === 0 ? batchSize : remainingNeeded + 5);
    const idSql = `SELECT p.id FROM products p WHERE ${whereClause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
    const [idRows] = await pool.query(idSql, [...params, queryLimit, dbOffset]);
    if (!idRows || idRows.length === 0) break;

    const candidateIds = idRows.map((r) => r.id);
    const hydratedBatch = await hydrateProductsByIds(candidateIds);
    for (const row of hydratedBatch) {
      collected.push(row);
      if (collected.length >= targetCount) break;
    }

    if (collected.length >= targetCount || idRows.length < queryLimit) {
      break;
    }
    dbOffset += idRows.length;
  }

  return collected;
}

async function listProducts(req, customWhere = [], customParams = []) {
  const getParam = (val) => (Array.isArray(val) ? val[0] : val);

  const { page, limit } = getPagination(req.query);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  const safePage = Math.min(Math.max(1, Number(page) || 1), 100);
  const safeOffset = (safePage - 1) * safeLimit;

  const where = ["p.status = 'active'", ...customWhere];
  const params = [...customParams];

  // Keyset (cursor) pagination for O(1) deep paging
  const cursor = getParam(req.query.cursor) || getParam(req.query.afterId);
  if (cursor && Number.isInteger(Number(cursor)) && Number(cursor) > 0) {
    where.push("p.id < ?");
    params.push(Number(cursor));
  }

  const categoryId = getParam(req.query.categoryId);
  if (categoryId && Number.isInteger(Number(categoryId))) {
    where.push("p.category_id = ?");
    params.push(Number(categoryId));
  }

  const rawCategory = getParam(req.query.category);
  if (rawCategory && typeof rawCategory === "string" && rawCategory.trim() && rawCategory.trim().toLowerCase() !== "all") {
    const cleanCat = rawCategory.trim().toLowerCase();
    const mappedSlug = cleanCat === "groceries" ? "daily-essentials" : cleanCat;
    const catNameGuess = mappedSlug.replace(/-/g, " ");
    where.push("p.category_id IN (SELECT id FROM categories WHERE is_active = 1 AND (LOWER(slug) IN (?, ?) OR LOWER(name) = ?))");
    params.push(cleanCat, mappedSlug, catNameGuess);
  }

  const rawCity = getParam(req.query.city);
  if (rawCity && typeof rawCity === "string" && rawCity.trim()) {
    const cleanCity = rawCity.trim().toLowerCase();
    const cityPattern = `${escapeLike(cleanCity)}%`;
    where.push("(LOWER(p.city) = ? OR LOWER(p.locality) LIKE ? OR LOWER(p.district) LIKE ?)");
    params.push(cleanCity, cityPattern, cityPattern);
  }

  const sellerId = getParam(req.query.sellerId);
  if (sellerId && Number.isInteger(Number(sellerId))) {
    where.push("p.seller_id = ?");
    params.push(Number(sellerId));
  }

  const minPrice = getParam(req.query.minPrice);
  if (minPrice !== undefined && !Number.isNaN(Number(minPrice)) && Number(minPrice) >= 0) {
    where.push("p.selling_price >= ?");
    params.push(Number(minPrice));
  }

  const maxPrice = getParam(req.query.maxPrice);
  if (maxPrice !== undefined && !Number.isNaN(Number(maxPrice)) && Number(maxPrice) >= 0) {
    where.push("p.selling_price <= ?");
    params.push(Number(maxPrice));
  }

  const type = getParam(req.query.type);
  if (type && typeof type === "string" && ["daily_essential", "near_expiry", "discount", "corporate_clearance"].includes(type)) {
    where.push("p.product_type = ?");
    params.push(type);
  }

  const rawQ = getParam(req.query.q);
  if (rawQ && typeof rawQ === "string" && rawQ.trim()) {
    const cleanQ = rawQ.trim();
    const words = cleanQ.replace(/[^a-zA-Z0-9]/g, " ").trim().split(/\s+/).filter(w => w.length >= 3);
    if (words.length > 0) {
      where.push("MATCH(p.name, p.brand, p.description) AGAINST(? IN BOOLEAN MODE)");
      const ftQuery = words.map(w => `+${w}*`).join(" ");
      params.push(ftQuery);
    } else {
      const escaped = escapeLike(cleanQ);
      where.push("(p.name LIKE ? OR p.brand LIKE ?)");
      const prefixPattern = `${escaped}%`;
      params.push(prefixPattern, prefixPattern);
    }
  }

  const whereClause = where.join(" AND ");
  const orderBy = sortClause(getParam(req.query.sort));

  let rawRows;
  try {
    rawRows = await fetchTwoPhaseRows(whereClause, params, orderBy, safeLimit, safeOffset);
  } catch (err) {
    if (err.code === "ER_PARSE_ERROR" || (err.message && err.message.includes("syntax error"))) {
      const fallbackWhere = ["p.status = 'active'", ...customWhere, "(p.name LIKE ? OR p.brand LIKE ?)"];
      const fallbackWhereClause = fallbackWhere.join(" AND ");
      const escaped = `${escapeLike(rawQ ? String(rawQ).trim() : "")}%`;
      const fRows = await fetchTwoPhaseRows(
        fallbackWhereClause,
        [...customParams, escaped, escaped],
        "p.id DESC",
        safeLimit,
        safeOffset
      );
      const fHasMore = fRows.length > safeLimit;
      const fTrimmed = fHasMore ? fRows.slice(0, safeLimit) : fRows;
      const fTotal = fHasMore ? safeOffset + fTrimmed.length + 1 : safeOffset + fTrimmed.length;
      return {
        rows: fTrimmed,
        meta: buildMeta(fTotal, safePage, safeLimit, { hasMore: fHasMore, approximate: fHasMore })
      };
    }
    throw err;
  }

  const hasMore = rawRows.length > safeLimit;
  const rows = hasMore ? rawRows.slice(0, safeLimit) : rawRows;
  const countCacheKey = `cnt_${whereClause}_${JSON.stringify(params)}`;
  const cachedTotal = appCache.get("product_counts", countCacheKey);

  let total;
  let approximate = false;
  if (!hasMore) {
    total = safeOffset + rows.length;
    appCache.set("product_counts", countCacheKey, total, 60 * 1000);
  } else if (cachedTotal !== null && cachedTotal >= safeOffset + rows.length) {
    total = cachedTotal;
  } else {
    total = safeOffset + rows.length + 1;
    approximate = true;
  }

  return {
    rows,
    meta: buildMeta(total, safePage, safeLimit, { hasMore, approximate })
  };
}

async function executeCachedListWithSWR(cacheKey, freshMs, staleMs, loaderFn, res) {
  res.set("Cache-Control", PUBLIC_PRODUCT_CACHE_HEADER);
  const swr = appCache.getSWR("products", cacheKey);

  if (swr.status === "HIT") {
    res.set("X-Cache", "HIT");
    return swr.value;
  }

  if (swr.status === "STALE") {
    res.set("X-Cache", "STALE");
    // Coalesced background refresh; errors ignored so stale response stays fast
    if (!inFlightRequests.has(cacheKey)) {
      coalesce(cacheKey, async () => {
        const fresh = await loaderFn();
        appCache.setSWR("products", cacheKey, fresh, freshMs, staleMs);
        return fresh;
      }).catch(() => {});
    }
    return swr.value;
  }

  res.set("X-Cache", "MISS");
  return coalesce(cacheKey, async () => {
    // Re-check cache in case a concurrent waiter just populated it
    const doubleCheck = appCache.getSWR("products", cacheKey);
    if (doubleCheck.status === "HIT") return doubleCheck.value;
    const result = await loaderFn();
    appCache.setSWR("products", cacheKey, result, freshMs, staleMs);
    return result;
  });
}

const getAllProducts = asyncHandler(async (req, res) => {
  const cacheKey = buildListCacheKey("all", req.query);
  const result = await executeCachedListWithSWR(
    cacheKey,
    CACHE_FRESH_TTL_MS,
    CACHE_STALE_WINDOW_MS,
    () => listProducts(req),
    res
  );
  return success(res, "Products fetched successfully", result.rows, 200, result.meta);
});

const getProductById = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError("Invalid product ID", 400);
  }

  const cacheKey = `id_${id}`;
  const cached = appCache.get("product_detail", cacheKey);
  res.set("Cache-Control", PUBLIC_PRODUCT_CACHE_HEADER);
  if (cached) {
    res.set("X-Cache", "HIT");
    return success(res, "Product fetched successfully", cached);
  }

  const product = await coalesce(`detail_${cacheKey}`, () => findProductById(id, false));
  if (!product) {
    throw new AppError("Product not found", 404);
  }
  appCache.set("product_detail", cacheKey, product, CACHE_FRESH_TTL_MS);
  res.set("X-Cache", "MISS");
  return success(res, "Product fetched successfully", product);
});

const searchProducts = asyncHandler(async (req, res) => {
  const cacheKey = buildListCacheKey("search", req.query);
  const result = await executeCachedListWithSWR(
    cacheKey,
    SEARCH_CACHE_FRESH_TTL_MS,
    SEARCH_CACHE_STALE_WINDOW_MS,
    () => listProducts(req),
    res
  );
  return success(res, "Search results fetched successfully", result.rows, 200, result.meta);
});

const filterProducts = asyncHandler(async (req, res) => {
  const cacheKey = buildListCacheKey("filter", req.query);
  const result = await executeCachedListWithSWR(
    cacheKey,
    SEARCH_CACHE_FRESH_TTL_MS,
    SEARCH_CACHE_STALE_WINDOW_MS,
    () => listProducts(req),
    res
  );
  return success(res, "Filtered products fetched successfully", result.rows, 200, result.meta);
});

const discountProducts = asyncHandler(async (req, res) => {
  const cacheKey = buildListCacheKey("discounts", req.query);
  const result = await executeCachedListWithSWR(
    cacheKey,
    CACHE_FRESH_TTL_MS,
    CACHE_STALE_WINDOW_MS,
    () => listProducts(req, ["p.discount_percent > 0"]),
    res
  );
  return success(res, "Discount products fetched successfully", result.rows, 200, result.meta);
});

const nearExpiryProducts = asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days || 30), 1), 180);
  const cacheKey = buildListCacheKey(`near_expiry_${days}`, req.query);
  const result = await executeCachedListWithSWR(
    cacheKey,
    CACHE_FRESH_TTL_MS,
    CACHE_STALE_WINDOW_MS,
    () =>
      listProducts(
        req,
        ["p.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)"],
        [days]
      ),
    res
  );
  return success(res, "Near expiry products fetched successfully", result.rows, 200, result.meta);
});

const nearbyProducts = asyncHandler(async (req, res) => {
  const lat = Number(req.query.latitude);
  const lng = Number(req.query.longitude);

  if (Number.isNaN(lat) || lat < -90 || lat > 90) {
    throw new AppError("Invalid latitude (must be between -90 and 90)", 400);
  }
  if (Number.isNaN(lng) || lng < -180 || lng > 180) {
    throw new AppError("Invalid longitude (must be between -180 and 180)", 400);
  }

  const radiusInput = req.query.radiusKm !== undefined ? req.query.radiusKm : req.query.radius;
  const radiusKm = Math.min(Math.max(Number(radiusInput || 10), 0.1), 200);
  const { page, limit } = getPagination(req.query);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  const safePage = Math.max(1, Number(page) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const nearbyCacheKey = `nearby_${lat.toFixed(3)}_${lng.toFixed(3)}_${radiusKm}_${safePage}_${safeLimit}`;
  const cachedNearby = appCache.get("nearby", nearbyCacheKey);
  res.set("Cache-Control", PUBLIC_PRODUCT_CACHE_HEADER);
  if (cachedNearby) {
    res.set("X-Cache", "HIT");
    return success(res, "Nearby products fetched successfully", cachedNearby.rows, 200, cachedNearby.meta);
  }

  const result = await coalesce(`geo_${nearbyCacheKey}`, async () => {
    const latDelta = radiusKm / 111.0;
    const minLat = Math.max(-90, lat - latDelta);
    const maxLat = Math.min(90, lat + latDelta);

    const cosLat = Math.cos((lat * Math.PI) / 180);
    const lonDelta = radiusKm / (111.0 * Math.max(Math.abs(cosLat), 0.01));

    let lngCondition = "s.longitude BETWEEN ? AND ?";
    let lngParams = [lng - lonDelta, lng + lonDelta];

    if (lng - lonDelta < -180) {
      lngCondition = "(s.longitude >= ? OR s.longitude <= ?)";
      lngParams = [lng - lonDelta + 360, lng + lonDelta];
    } else if (lng + lonDelta > 180) {
      lngCondition = "(s.longitude >= ? OR s.longitude <= ?)";
      lngParams = [lng - lonDelta, lng + lonDelta - 360];
    }

    const distanceSql = `(6371 * ACOS(LEAST(1, GREATEST(-1,
      COS(RADIANS(?)) * COS(RADIANS(s.latitude)) * COS(RADIANS(s.longitude) - RADIANS(?)) +
      SIN(RADIANS(?)) * SIN(RADIANS(s.latitude))
    ))))`;

    const whereClause = `
      ${PUBLIC_PRODUCT_CONDITION}
      AND s.latitude BETWEEN ? AND ?
      AND ${lngCondition}
    `;

    const baseParams = [minLat, maxLat, ...lngParams];
    const distanceParams = [lat, lng, lat];

    const rowSql = `
      SELECT ${productListSelect}, ${distanceSql} AS distance_km
      ${PUBLIC_PRODUCT_JOINS}
      WHERE ${whereClause}
      HAVING distance_km <= ?
      ORDER BY distance_km ASC
      LIMIT ? OFFSET ?
    `;
    const [rawRows] = await pool.query(rowSql, [
      ...distanceParams,
      ...baseParams,
      radiusKm,
      safeLimit + 1,
      safeOffset
    ]);

    const hasMore = rawRows.length > safeLimit;
    const rows = hasMore ? rawRows.slice(0, safeLimit) : rawRows;
    const total = hasMore ? safeOffset + rows.length + 1 : safeOffset + rows.length;
    const meta = buildMeta(total, safePage, safeLimit, { hasMore, approximate: hasMore });
    return { rows, meta };
  });

  appCache.set("nearby", nearbyCacheKey, result, CACHE_FRESH_TTL_MS);
  res.set("X-Cache", "MISS");
  return success(res, "Nearby products fetched successfully", result.rows, 200, result.meta);
});

const reportProduct = asyncHandler(async (req, res) => {
  const productId = req.params.id;
  const { reason, description } = req.body;

  const [products] = await pool.execute(
    "SELECT id FROM products WHERE id = ? AND status != 'deleted' LIMIT 1",
    [productId]
  );
  if (!products[0]) throw new AppError("Product not found", 404);

  await pool.execute(
    `INSERT INTO product_reports (product_id, reporter_id, reason, description)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       reason = VALUES(reason),
       description = VALUES(description),
       status = 'pending',
       updated_at = CURRENT_TIMESTAMP`,
    [productId, req.user.id, reason, description || null]
  );

  return success(res, "Fraud report submitted. Our team will review it shortly.", null, 201);
});

const deleteProduct = asyncHandler(async (req, res, next) => {
  const sellerController = require("./sellerController");
  return sellerController.deleteProduct(req, res, next);
});

let prewarmTimer = null;
let prewarmActive = false;

async function warmProductQuery(cacheKey, loaderFn, freshMs = CACHE_FRESH_TTL_MS, staleMs = CACHE_STALE_WINDOW_MS) {
  return coalesce(cacheKey, async () => {
    const result = await loaderFn();
    appCache.setSWR("products", cacheKey, result, freshMs, staleMs);
    return result;
  });
}

async function runPrewarmCycle() {
  if (!prewarmActive) return;
  const targets = [
    {
      cacheKey: buildListCacheKey("all", {}),
      loader: () => listProducts({ query: {} })
    },
    {
      cacheKey: buildListCacheKey("all", { page: "1", limit: "20" }),
      loader: () => listProducts({ query: { page: "1", limit: "20" } })
    },
    {
      cacheKey: buildListCacheKey("all", { page: "2", limit: "20" }),
      loader: () => listProducts({ query: { page: "2", limit: "20" } })
    },
    {
      cacheKey: buildListCacheKey("all", { page: "3", limit: "20" }),
      loader: () => listProducts({ query: { page: "3", limit: "20" } })
    },
    {
      cacheKey: buildListCacheKey("discounts", {}),
      loader: () => listProducts({ query: {} }, ["p.discount_percent > 0"])
    },
    {
      cacheKey: buildListCacheKey("near_expiry_30", {}),
      loader: () =>
        listProducts(
          { query: {} },
          ["p.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)"],
          [30]
        )
    }
  ];

  for (const t of targets) {
    if (!prewarmActive) break;
    try {
      await warmProductQuery(t.cacheKey, t.loader);
    } catch (err) {
      if (process.env.NODE_ENV !== "test") {
        console.warn("[CACHE PREWARM] Skipped due to DB error:", err.message);
      }
      break;
    }
  }
}

function scheduleNextPrewarm(delayMs) {
  if (!prewarmActive) return;
  prewarmTimer = setTimeout(async () => {
    await runPrewarmCycle();
    const jitter = Math.floor(Math.random() * 5000);
    scheduleNextPrewarm(60 * 1000 + jitter);
  }, delayMs);
  if (typeof prewarmTimer.unref === "function") {
    prewarmTimer.unref();
  }
}

function startCachePrewarmer() {
  if (prewarmActive) return;
  prewarmActive = true;
  const startupJitter = 200 + Math.floor(Math.random() * 500);
  scheduleNextPrewarm(startupJitter);
}

function stopCachePrewarmer() {
  prewarmActive = false;
  if (prewarmTimer) {
    clearTimeout(prewarmTimer);
    prewarmTimer = null;
  }
}

module.exports = {
  getAllProducts,
  getProductById,
  searchProducts,
  filterProducts,
  discountProducts,
  nearExpiryProducts,
  nearbyProducts,
  reportProduct,
  deleteProduct,
  clearHotCache,
  startCachePrewarmer,
  stopCachePrewarmer
};
