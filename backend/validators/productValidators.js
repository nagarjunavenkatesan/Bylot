const { body, query, param } = require("express-validator");
const { isServiceAvailableState } = require("../config/indiaLocations");

function isSafeImageUrl(value) {
  if (value === null || value === undefined) return true;
  const trimmed = String(value).trim();
  if (!trimmed) return true;
  return /^(https?:\/\/|\/uploads\/)/i.test(trimmed);
}

function isNotExpiredDate(value) {
  if (value === null || value === undefined || value === "") return true;
  const raw = String(value).trim();
  let parsed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    parsed = new Date(y, m - 1, d);
  } else {
    parsed = new Date(raw);
  }
  if (isNaN(parsed.getTime())) {
    throw new Error("Invalid expiry date format");
  }
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetMidnight = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  if (targetMidnight < todayMidnight) {
    throw new Error("Expiry date cannot be in the past");
  }
  return true;
}

const productId = [
  param("id").isInt({ min: 1 })
];

const productList = [
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  query("categoryId").optional().isInt({ min: 1 }),
  query("category").optional().isString().trim().isLength({ max: 60 }),
  query("city").optional().isString().trim().isLength({ max: 60 }),
  query("sellerId").optional().isInt({ min: 1 }),
  query("minPrice").optional().isFloat({ min: 0 }),
  query("maxPrice").optional().isFloat({ min: 0 }),
  query("q").optional().isString().trim().isLength({ max: 120 }),
  query("type").optional().isIn(["daily_essential", "near_expiry", "discount", "corporate_clearance"]),
  query("sort").optional().isIn(["newest", "price_asc", "price_desc", "discount_desc", "expiry_asc"])
];

const nearby = [
  query("latitude").isFloat({ min: -90, max: 90 }),
  query("longitude").isFloat({ min: -180, max: 180 }),
  query("radiusKm").optional().isFloat({ min: 0.1, max: 200 }),
  query("radius").optional().isFloat({ min: 0.1, max: 200 }),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 50 })
];

const createProduct = [
  body("categoryId").optional({ nullable: true }).isInt({ min: 1 }),
  body("category").optional({ nullable: true }).isString().trim(),
  body("name").trim().isLength({ min: 2, max: 180 }),
  body("description").optional({ nullable: true }).trim().isLength({ max: 2000 }),
  body("sku").optional({ nullable: true }).trim().isLength({ max: 80 }),
  body("brand").optional({ nullable: true }).trim().isLength({ max: 120 }),
  body("mrp").isFloat({ gt: 0 }).withMessage("MRP must be greater than 0"),
  body("sellingPrice").isFloat({ gt: 0 }).withMessage("Selling price must be greater than 0").custom((value, { req }) => {
    const mrp = Number(req.body.mrp);
    if (!Number.isNaN(mrp) && Number(value) > mrp) {
      throw new Error("sellingPrice cannot exceed mrp");
    }
    return true;
  }),
  body("price").optional().isFloat({ gt: 0 }).withMessage("Price must be greater than 0"),
  body("originalPrice").optional().isFloat({ gt: 0 }).withMessage("Original price must be greater than 0"),
  body("stockQuantity").optional().isInt({ min: 0 }),
  body("lowStockThreshold").optional().isInt({ min: 0 }),
  body("expiryDate").optional({ nullable: true }).custom(isNotExpiredDate),
  body("manufactureDate").optional({ nullable: true }),
  body("batchNumber").optional({ nullable: true }).trim().isLength({ max: 80 }),
  body("productType").optional().isIn(["daily_essential", "near_expiry", "discount", "corporate_clearance"]),
  body("imageUrl").optional({ nullable: true }).isString().isLength({ max: 500 }).custom((value) => {
    if (!isSafeImageUrl(value)) {
      throw new Error("imageUrl must use http://, https://, or a /uploads/ path");
    }
    return true;
  }),
  body("status").optional().isIn(["active", "inactive"]),
  body("state").optional({ nullable: true }).trim().custom((value) => {
    if (value && !isServiceAvailableState(value)) {
      throw new Error("Bylot service is currently available only in Tamil Nadu.");
    }
    return true;
  }),
  body("district").optional({ nullable: true }).trim().isLength({ max: 100 }),
  body("city").optional({ nullable: true }).trim().isLength({ max: 100 }),
  body("locality").optional({ nullable: true }).trim().isLength({ max: 190 }),
  body("country").optional({ nullable: true }).trim().isLength({ max: 80 })
];

const updateProduct = [
  body("categoryId").optional().isInt({ min: 1 }),
  body("name").optional().trim().isLength({ min: 2, max: 180 }),
  body("description").optional({ nullable: true }).trim().isLength({ max: 2000 }),
  body("sku").optional({ nullable: true }).trim().isLength({ max: 80 }),
  body("brand").optional({ nullable: true }).trim().isLength({ max: 120 }),
  body("mrp").optional().isFloat({ gt: 0 }).withMessage("MRP must be greater than 0"),
  body("sellingPrice").optional().isFloat({ gt: 0 }).withMessage("Selling price must be greater than 0").custom((value, { req }) => {
    if (req.body.mrp !== undefined) {
      const mrp = Number(req.body.mrp);
      if (!Number.isNaN(mrp) && Number(value) > mrp) {
        throw new Error("sellingPrice cannot exceed mrp");
      }
    }
    return true;
  }),
  body("price").optional().isFloat({ gt: 0 }).withMessage("Price must be greater than 0"),
  body("originalPrice").optional().isFloat({ gt: 0 }).withMessage("Original price must be greater than 0"),
  body("stockQuantity").optional().isInt({ min: 0 }),
  body("lowStockThreshold").optional().isInt({ min: 0 }),
  body("expiryDate").optional({ nullable: true }).isISO8601().custom(isNotExpiredDate),
  body("manufactureDate").optional({ nullable: true }).isISO8601(),
  body("batchNumber").optional({ nullable: true }).trim().isLength({ max: 80 }),
  body("productType").optional().isIn(["daily_essential", "near_expiry", "discount", "corporate_clearance"]),
  body("imageUrl").optional({ nullable: true }).isString().isLength({ max: 500 }).custom((value) => {
    if (!isSafeImageUrl(value)) {
      throw new Error("imageUrl must use http://, https://, or a /uploads/ path");
    }
    return true;
  }),
  body("status").optional().isIn(["active", "inactive"]),
  body("state").optional({ nullable: true }).trim().custom((value) => {
    if (value && !isServiceAvailableState(value)) {
      throw new Error("Bylot service is currently available only in Tamil Nadu.");
    }
    return true;
  }),
  body("district").optional({ nullable: true }).trim().isLength({ max: 100 }),
  body("city").optional({ nullable: true }).trim().isLength({ max: 100 }),
  body("locality").optional({ nullable: true }).trim().isLength({ max: 190 }),
  body("country").optional({ nullable: true }).trim().isLength({ max: 80 })
];

const inventory = [
  body("stockQuantity").isInt({ min: 0 }),
  body("lowStockThreshold").optional().isInt({ min: 0 }),
  body("status").optional().isIn(["active", "inactive", "out_of_stock"])
];

module.exports = {
  productId,
  productList,
  nearby,
  createProduct,
  updateProduct,
  inventory
};
