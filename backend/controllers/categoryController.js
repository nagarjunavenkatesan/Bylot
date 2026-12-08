const { pool } = require("../config/db");
const { success } = require("../utils/apiResponse");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { getPagination, buildMeta } = require("../utils/pagination");
const { baseProductQuery, baseProductCountQuery } = require("../models/productModel");
const { appCache } = require("../utils/cache");

const CATEGORY_CACHE_TTL_MS = 60 * 1000; // 60 seconds
const CATEGORY_PRODUCTS_CACHE_TTL_MS = 30 * 1000; // 30 seconds

const getCategories = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
  const cached = appCache.get("categories", "all_active");
  if (cached) {
    res.set("X-Cache", "HIT");
    return success(res, "Categories fetched successfully", cached);
  }

  const [rows] = await pool.execute("SELECT * FROM categories WHERE is_active = TRUE ORDER BY name ASC");
  appCache.set("categories", "all_active", rows, CATEGORY_CACHE_TTL_MS);
  res.set("X-Cache", "MISS");
  return success(res, "Categories fetched successfully", rows);
});

const getCategoryProducts = asyncHandler(async (req, res) => {
  const categoryId = Number(req.params.id);
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    throw new AppError("Invalid category ID", 400);
  }

  const { page, limit } = getPagination(req.query);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  const safePage = Math.max(1, Number(page) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const cacheKey = `cat_${categoryId}_p${safePage}_l${safeLimit}`;
  res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  const cached = appCache.get("category_products", cacheKey);
  if (cached) {
    res.set("X-Cache", "HIT");
    return success(res, "Category products fetched successfully", cached.products, 200, cached.meta);
  }

  const [categories] = await pool.execute("SELECT id, name FROM categories WHERE id = ? AND is_active = TRUE", [categoryId]);
  if (!categories[0]) throw new AppError("Category not found", 404);

  const whereClause = "p.category_id = ?";
  const [[countRows], [products]] = await Promise.all([
    pool.query(baseProductCountQuery(whereClause), [categoryId]),
    pool.query(
      `${baseProductQuery(whereClause)} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
      [categoryId, safeLimit, safeOffset]
    )
  ]);

  const meta = buildMeta(countRows[0]?.total || 0, safePage, safeLimit);
  appCache.set("category_products", cacheKey, { products, meta }, CATEGORY_PRODUCTS_CACHE_TTL_MS);
  res.set("X-Cache", "MISS");

  return success(res, "Category products fetched successfully", products, 200, meta);
});

module.exports = {
  getCategories,
  getCategoryProducts
};
