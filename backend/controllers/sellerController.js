const { pool } = require("../config/db");
const { success } = require("../utils/apiResponse");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const slugify = require("../utils/slugify");
const { getPagination, buildMeta } = require("../utils/pagination");
const { findSellerByUserId } = require("../models/sellerModel");
const { findProductById } = require("../models/productModel");
const { publicFileUrl, deleteUploadedImagePair } = require("../middleware/uploadMiddleware");
const { clearHotCache } = require("./productController");
const { appCache } = require("../utils/cache");
const { isServiceAvailableState, resolveServiceState } = require("../config/indiaLocations");
const auditLogger = require("../security/auditLogger");

async function requireSeller(userId) {
  const seller = await findSellerByUserId(userId);
  if (!seller) throw new AppError("Seller profile not found", 404);
  return seller;
}

async function ensureAdminSellerProfile(user) {
  if (user.role !== "admin") {
    throw new AppError("Only administrators can auto-create an approved seller profile", 403);
  }
  const seller = await findSellerByUserId(user.id);
  if (seller) {
    return seller;
  }

  const businessName = `${user.name || "Bylot"} Store`;
  const [ins] = await pool.execute(
    `INSERT INTO sellers (user_id, business_name, business_type, approval_status, status, country)
     VALUES (?, ?, 'mixed', 'approved', 'active', 'India')`,
    [user.id, businessName]
  );
  return {
    id: ins.insertId,
    user_id: user.id,
    business_name: businessName,
    approval_status: "approved",
    status: "active"
  };
}

async function requireApprovedSeller(user) {
  if (user.status !== "active") {
    throw new AppError("Your user account is suspended or inactive", 403);
  }
  if (user.role === "admin") {
    return ensureAdminSellerProfile(user);
  }
  const seller = await findSellerByUserId(user.id);
  if (!seller) {
    // Direct listing: automatically provision an active seller profile on first listing/upload
    const businessName = `${user.name || "Bylot"} Store`;
    const [ins] = await pool.execute(
      `INSERT INTO sellers (user_id, business_name, business_type, contact_email, contact_phone, approval_status, status, country)
       VALUES (?, ?, 'mixed', ?, ?, 'approved', 'active', 'India')`,
      [user.id, businessName, user.email || null, user.phone || null]
    );
    if (user.role === "customer") {
      await pool.execute("UPDATE users SET role = 'seller' WHERE id = ? AND role = 'customer'", [user.id]);
    }
    return {
      id: ins.insertId,
      user_id: user.id,
      business_name: businessName,
      contact_phone: user.phone || null,
      approval_status: "approved",
      status: "active"
    };
  }
  if (seller.approval_status === "rejected") {
    throw new AppError("Your seller account was rejected and cannot publish listings", 403);
  }
  if (seller.approval_status === "pending") {
    // Auto-activate legacy pending profiles for direct listing
    await pool.execute(
      "UPDATE sellers SET approval_status = 'approved', status = 'active' WHERE id = ?",
      [seller.id]
    );
    if (user.role === "customer") {
      await pool.execute("UPDATE users SET role = 'seller' WHERE id = ? AND role = 'customer'", [user.id]);
    }
    return {
      ...seller,
      approval_status: "approved",
      status: "active"
    };
  }
  if (seller.approval_status !== "approved" || seller.status !== "active") {
    throw new AppError("Your seller account is inactive", 403);
  }
  if (user.role === "customer") {
    await pool.execute("UPDATE users SET role = 'seller' WHERE id = ? AND role = 'customer'", [user.id]);
  }
  return seller;
}

function discountPercent(mrp, sellingPrice) {
  if (!mrp || Number(mrp) <= 0) return 0;
  return Math.max(0, Number((((mrp - sellingPrice) / mrp) * 100).toFixed(2)));
}

async function resolveCategoryId(categoryInput, categoryNameInput) {
  if (categoryInput !== undefined && categoryInput !== null && Number.isInteger(Number(categoryInput)) && Number(categoryInput) > 0) {
    const [rows] = await pool.execute("SELECT id FROM categories WHERE id = ? AND is_active = 1 LIMIT 1", [Number(categoryInput)]);
    if (rows.length > 0) {
      return rows[0].id;
    }
  }

  const categoryName = (typeof categoryNameInput === 'string' && categoryNameInput.trim())
    ? categoryNameInput.trim()
    : ((typeof categoryInput === 'string' && categoryInput.trim()) ? categoryInput.trim() : 'Daily Essentials');

  const slug = slugify(categoryName);
  const [rows] = await pool.execute("SELECT id FROM categories WHERE name = ? OR slug = ? LIMIT 1", [categoryName, slug]);
  if (rows.length > 0) {
    return rows[0].id;
  }

  const [ins] = await pool.execute(
    "INSERT INTO categories (name, slug, description, is_active) VALUES (?, ?, ?, ?)",
    [categoryName, slug, `${categoryName} category`, 1]
  );
  appCache.invalidateNamespace("categories");
  return ins.insertId;
}

function isPastCalendarDate(rawDate) {
  if (!rawDate) return false;
  let parsed;
  if (rawDate instanceof Date) {
    parsed = rawDate;
  } else {
    const str = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split("-").map(Number);
      parsed = new Date(y, m - 1, d);
    } else {
      parsed = new Date(str);
    }
  }
  if (isNaN(parsed.getTime())) return false;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetMidnight = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  return targetMidnight < todayMidnight;
}

async function generateProductItemId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let isUnique = false;
  let productItemId = '';
  while (!isUnique) {
    let id = 'PRD-';
    for (let i = 0; i < 6; i++) {
      id += chars[Math.floor(Math.random() * chars.length)];
    }
    const [existing] = await pool.execute(
      'SELECT id FROM products WHERE product_item_id = ? LIMIT 1',
      [id]
    );
    if (!existing || existing.length === 0) {
      productItemId = id;
      isUnique = true;
    }
  }
  return productItemId;
}

const addProduct = asyncHandler(async (req, res) => {
  try {
    const [seller, productItemId] = await Promise.all([
      req.user.role === "admin"
        ? ensureAdminSellerProfile(req.user)
        : requireApprovedSeller(req.user),
      generateProductItemId()
    ]);

  const body = req.body;
  const name = body.name ? String(body.name).trim() : '';
  if (!name || name.length < 2 || name.length > 180) {
    throw new AppError("Product name must be between 2 and 180 characters", 400);
  }

  let submittedPhone = null;
  if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== "") {
    const cleanPhone = String(body.phone).trim();
    const phoneDigits = cleanPhone.replace(/\D/g, "");
    const localDigits = (phoneDigits.length === 12 && phoneDigits.startsWith("91"))
      ? phoneDigits.slice(2)
      : phoneDigits;
    if (cleanPhone.length > 30 || localDigits.length !== 10) {
      throw new AppError("Phone number must be 10 digits", 400);
    }
    submittedPhone = cleanPhone;
  }

  const sellingPrice = Number(body.sellingPrice ?? body.price ?? 0);
  const mrp = Number(body.mrp ?? body.originalPrice ?? sellingPrice);

  if (Number.isNaN(sellingPrice) || sellingPrice <= 0) {
    throw new AppError("Selling price must be greater than 0", 400);
  }
  if (Number.isNaN(mrp) || mrp <= 0) {
    throw new AppError("MRP must be greater than 0", 400);
  }
  if (sellingPrice > mrp) {
    throw new AppError("Selling price cannot exceed MRP", 400);
  }
  if (body.expiryDate && isPastCalendarDate(body.expiryDate)) {
    throw new AppError("Expired products cannot be listed (expiryDate is in the past)", 400);
  }

  // Stock quantity must correctly accept 0 without defaulting to 10
  const stockQuantity = body.stockQuantity !== undefined ? Number(body.stockQuantity) : 0;
  if (Number.isNaN(stockQuantity) || !Number.isInteger(stockQuantity) || stockQuantity < 0) {
    throw new AppError("Stock quantity must be a non-negative integer", 400);
  }

  let canonicalState = "Tamil Nadu";
  if (body.state !== undefined && body.state !== null && String(body.state).trim() !== "") {
    if (!isServiceAvailableState(body.state)) {
      throw new AppError("Bylot service is currently available only in Tamil Nadu.", 400);
    }
    canonicalState = resolveServiceState(body.state);
  }

  const categoryId = await resolveCategoryId(body.categoryId, body.category);

  // Sellers may set only 'active' or 'inactive' on their own products
  const productStatus = body.status === "inactive" ? "inactive" : (stockQuantity === 0 ? "out_of_stock" : "active");
  const slug = `${slugify(name)}-${Date.now()}`;
  const discount = discountPercent(mrp, sellingPrice);

  let imageUrl = body.imageUrl || null;
  if (req.file) {
    imageUrl = publicFileUrl(req, req.file);
  } else if (body.image && typeof body.image === 'string' && body.image.startsWith('http')) {
    imageUrl = body.image;
  }

function parseValidCoord(raw, min, max) {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= min && num <= max ? Number(num.toFixed(7)) : null;
}

function extractLocationCoords(rawLocation, rawLat, rawLng) {
  let latitude = parseValidCoord(rawLat, -90, 90);
  let longitude = parseValidCoord(rawLng, -180, 180);

  if ((latitude === null || longitude === null) && typeof rawLocation === "string") {
    const match = rawLocation.match(/(?:[?&](?:q|query)=|@)(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
    if (match) {
      const parsedLat = parseValidCoord(match[1], -90, 90);
      const parsedLng = parseValidCoord(match[2], -180, 180);
      if (parsedLat !== null && parsedLng !== null) {
        latitude = parsedLat;
        longitude = parsedLng;
      }
    }
  }

  return { latitude, longitude };
}

  const rawLocation = body.location ? String(body.location).trim() : "";
  const country = body.country ? String(body.country).trim() : "India";
  const district = body.district ? String(body.district).trim().slice(0, 100) : null;
  const city = body.city
    ? String(body.city).trim().slice(0, 100)
    : (rawLocation ? rawLocation.slice(0, 100) : null);
  const locality = body.locality ? String(body.locality).trim().slice(0, 190) : null;
  const { latitude: parsedLat, longitude: parsedLng } = extractLocationCoords(rawLocation, body.latitude, body.longitude);

  const [result] = await pool.execute(
    `INSERT INTO products
     (product_item_id, seller_id, category_id, name, slug, description, sku, brand, mrp, selling_price, discount_percent,
      stock_quantity, low_stock_threshold, expiry_date, manufacture_date, batch_number, product_type, image_url, status,
      country, state, district, city, locality)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      productItemId,
      seller.id,
      categoryId,
      name,
      slug,
      body.description || null,
      body.sku || null,
      body.brand || null,
      mrp,
      sellingPrice,
      discount,
      stockQuantity,
      Number(body.lowStockThreshold) || 5,
      body.expiryDate || null,
      body.manufactureDate || null,
      body.batchNumber || null,
      body.productType || "daily_essential",
      imageUrl,
      productStatus,
      country,
      canonicalState,
      district,
      city,
      locality
    ]
  );

  clearHotCache();

  const profileTasks = [];
  if (submittedPhone && submittedPhone !== req.user.phone) {
    profileTasks.push(pool.execute("UPDATE users SET phone = ? WHERE id = ?", [submittedPhone, req.user.id]));
  }

  const sellerUpdates = [];
  const sellerParams = [];
  if (submittedPhone && submittedPhone !== seller.contact_phone) {
    sellerUpdates.push("contact_phone = ?");
    sellerParams.push(submittedPhone);
  }
  if (rawLocation && rawLocation.slice(0, 190) !== seller.address_line1) {
    sellerUpdates.push("address_line1 = ?");
    sellerParams.push(rawLocation.slice(0, 190));
  }
  if (district && district !== seller.city) {
    sellerUpdates.push("city = ?");
    sellerParams.push(district);
  }
  if (parsedLat !== null && parsedLng !== null) {
    sellerUpdates.push("latitude = ?", "longitude = ?");
    sellerParams.push(parsedLat, parsedLng);
  }
  if (sellerUpdates.length > 0) {
    profileTasks.push(
      pool.execute(`UPDATE sellers SET ${sellerUpdates.join(", ")} WHERE id = ?`, [...sellerParams, seller.id])
    );
  }

  if (profileTasks.length > 0) {
    await Promise.all(profileTasks);
  }
  const product = await findProductById(result.insertId, true);
  return success(res, "Product added successfully", product, 201);
  } catch (err) {
    if (req.file) {
      deleteUploadedImagePair(req.file.path);
    }
    throw err;
  }
});

const upsertSellerProfile = asyncHandler(async (req, res) => {
  const body = req.body;
  let sellerState = "Tamil Nadu";
  if (body.state !== undefined && body.state !== null && String(body.state).trim() !== "") {
    if (!isServiceAvailableState(body.state)) {
      throw new AppError("Bylot service is currently available only in Tamil Nadu.", 400);
    }
    sellerState = resolveServiceState(body.state);
  }
  const existing = await findSellerByUserId(req.user.id);

  if (existing) {
    // CRITICAL SECURITY: Saving a profile MUST NEVER change rejected/inactive seller status
    await pool.execute(
      `UPDATE sellers SET business_name = ?, business_type = ?, gst_number = ?, license_number = ?,
       contact_email = ?, contact_phone = ?, address_line1 = ?, address_line2 = ?, city = ?, state = ?,
       postal_code = ?, country = ?, latitude = ?, longitude = ?,
       approval_status = CASE WHEN approval_status = 'pending' THEN 'approved' ELSE approval_status END,
       status = CASE WHEN approval_status = 'pending' THEN 'active' ELSE status END
       WHERE user_id = ?`,
      [
        body.businessName,
        body.businessType || "mixed",
        body.gstNumber || null,
        body.licenseNumber || null,
        body.contactEmail || null,
        body.contactPhone || null,
        body.addressLine1 || null,
        body.addressLine2 || null,
        body.city || null,
        sellerState,
        body.postalCode || null,
        body.country || "India",
        body.latitude || null,
        body.longitude || null,
        req.user.id
      ]
    );
  } else {
    // Direct listing enabled: new seller profiles activate immediately
    await pool.execute(
      `INSERT INTO sellers
       (user_id, business_name, business_type, gst_number, license_number, contact_email, contact_phone,
        address_line1, address_line2, city, state, postal_code, country, latitude, longitude, approval_status, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 'active')`,
      [
        req.user.id,
        body.businessName,
        body.businessType || "mixed",
        body.gstNumber || null,
        body.licenseNumber || null,
        body.contactEmail || null,
        body.contactPhone || null,
        body.addressLine1 || null,
        body.addressLine2 || null,
        body.city || null,
        sellerState,
        body.postalCode || null,
        body.country || "India",
        body.latitude || null,
        body.longitude || null
      ]
    );
  }

  await pool.execute("UPDATE users SET role = 'seller' WHERE id = ? AND role = 'customer'", [req.user.id]);
  const updatedSeller = await findSellerByUserId(req.user.id);
  const msg = existing
    ? "Seller profile updated successfully"
    : "Seller profile activated successfully";
  return success(res, msg, updatedSeller, existing ? 200 : 201);
});

const getSellerProfile = asyncHandler(async (req, res) => {
  const seller = await findSellerByUserId(req.user.id);
  if (!seller) throw new AppError("Seller profile not found", 404);
  return success(res, "Seller profile fetched successfully", seller);
});

const uploadProductImage = asyncHandler(async (req, res) => {
  // Only approved sellers or admins can upload product images
  try {
    if (req.user.role !== "admin") {
      await requireApprovedSeller(req.user);
    }
  } catch (err) {
    if (req.file) {
      deleteUploadedImagePair(req.file.path);
    }
    throw err;
  }

  if (!req.file) throw new AppError("Product image is required", 400);
  const fileUrl = publicFileUrl(req, req.file);
  return success(res, "Product image uploaded successfully", {
    imageUrl: fileUrl,
    url: fileUrl,
    filename: req.file.filename,
    mimetype: req.file.mimetype
  }, 201);
});

const editProduct = asyncHandler(async (req, res) => {
  const product = await findProductById(req.params.id, true);
  if (!product) throw new AppError("Product not found", 404);
  if (product.status === "deleted") {
    throw new AppError("Deleted products cannot be edited or restored", 404);
  }

  const isAdmin = req.user.role === 'admin';
  const seller = await findSellerByUserId(req.user.id);
  const isOwner = seller && product.seller_id === seller.id;

  if (!isOwner && !isAdmin) {
    throw new AppError("You do not have permission to edit this product", 403);
  }

  if (!isAdmin) {
    if (req.user.status !== "active" || seller.approval_status !== "approved" || seller.status !== "active") {
      throw new AppError("Your seller account is not approved or is inactive", 403);
    }
    // Sellers CANNOT modify or unblock a product the admin blocked
    if (product.status === "blocked") {
      throw new AppError("This product was blocked by administrator and cannot be modified", 403);
    }
  }

  let imageUrl = req.body.imageUrl;
  if (req.file) {
    imageUrl = publicFileUrl(req, req.file);
  }

  let categoryId = undefined;
  if (req.body.categoryId !== undefined || req.body.category !== undefined) {
    categoryId = await resolveCategoryId(req.body.categoryId, req.body.category);
  }

  const sellingPrice = req.body.sellingPrice !== undefined ? Number(req.body.sellingPrice) : (req.body.price !== undefined ? Number(req.body.price) : undefined);
  const mrp = req.body.mrp !== undefined ? Number(req.body.mrp) : (req.body.originalPrice !== undefined ? Number(req.body.originalPrice) : undefined);

  if (sellingPrice !== undefined && (Number.isNaN(sellingPrice) || sellingPrice <= 0)) {
    throw new AppError("Selling price must be greater than 0", 400);
  }
  if (mrp !== undefined && (Number.isNaN(mrp) || mrp <= 0)) {
    throw new AppError("MRP must be greater than 0", 400);
  }
  if (req.body.expiryDate && isPastCalendarDate(req.body.expiryDate)) {
    throw new AppError("Expiry date cannot be in the past", 400);
  }

  const effectiveSellingPrice = sellingPrice !== undefined ? sellingPrice : Number(product.selling_price);
  const effectiveMrp = mrp !== undefined ? mrp : Number(product.mrp);
  if (effectiveSellingPrice > effectiveMrp) {
    throw new AppError("Selling price cannot exceed MRP", 400);
  }

  let statusToSet = undefined;
  if (req.body.status !== undefined) {
    if (isAdmin) {
      if (!["active", "inactive", "blocked", "out_of_stock"].includes(req.body.status)) {
        throw new AppError("Invalid product status", 400);
      }
      statusToSet = req.body.status;
    } else {
      // Sellers may change ONLY 'active' and 'inactive'
      if (!["active", "inactive"].includes(req.body.status)) {
        throw new AppError("Sellers can only set status to 'active' or 'inactive'", 400);
      }
      statusToSet = req.body.status;
    }
  }

  const stockQuantity = req.body.stockQuantity !== undefined ? Number(req.body.stockQuantity) : undefined;
  if (stockQuantity !== undefined && (Number.isNaN(stockQuantity) || !Number.isInteger(stockQuantity) || stockQuantity < 0)) {
    throw new AppError("Stock quantity must be a non-negative integer", 400);
  }

  // Auto-mark out_of_stock when active/out_of_stock product drops to 0;
  // restocking an out_of_stock product reactivates it without touching blocked or inactive items.
  if (stockQuantity === 0 && (!statusToSet || statusToSet === "active") && !["blocked", "inactive"].includes(product.status)) {
    statusToSet = "out_of_stock";
  } else if (
    stockQuantity !== undefined &&
    stockQuantity > 0 &&
    statusToSet === undefined &&
    product.status === "out_of_stock"
  ) {
    statusToSet = "active";
  }

  let stateToSet = undefined;
  if (req.body.state !== undefined) {
    if (req.body.state === null || req.body.state === "") {
      stateToSet = "Tamil Nadu";
    } else {
      if (!isServiceAvailableState(req.body.state)) {
        throw new AppError("Bylot service is currently available only in Tamil Nadu.", 400);
      }
      stateToSet = resolveServiceState(req.body.state);
    }
  }

  const rawEditCity = req.body.city !== undefined ? req.body.city : req.body.location;
  const updates = {
    category_id: categoryId,
    name: req.body.name ? String(req.body.name).trim() : undefined,
    description: req.body.description !== undefined ? req.body.description : undefined,
    sku: req.body.sku !== undefined ? req.body.sku : undefined,
    brand: req.body.brand !== undefined ? req.body.brand : undefined,
    mrp: mrp !== undefined ? mrp : undefined,
    selling_price: sellingPrice !== undefined ? sellingPrice : undefined,
    discount_percent: discountPercent(effectiveMrp, effectiveSellingPrice),
    stock_quantity: stockQuantity !== undefined ? stockQuantity : undefined,
    low_stock_threshold: req.body.lowStockThreshold !== undefined ? Number(req.body.lowStockThreshold) : undefined,
    expiry_date: req.body.expiryDate !== undefined ? req.body.expiryDate : undefined,
    manufacture_date: req.body.manufactureDate !== undefined ? req.body.manufactureDate : undefined,
    batch_number: req.body.batchNumber !== undefined ? req.body.batchNumber : undefined,
    product_type: req.body.productType !== undefined ? req.body.productType : undefined,
    image_url: imageUrl,
    status: statusToSet,
    country: req.body.country !== undefined ? String(req.body.country).trim() : undefined,
    state: stateToSet,
    district: req.body.district !== undefined ? (req.body.district ? String(req.body.district).trim().slice(0, 100) : null) : undefined,
    city: rawEditCity !== undefined ? (rawEditCity ? String(rawEditCity).trim().slice(0, 100) : null) : undefined,
    locality: req.body.locality !== undefined ? (req.body.locality ? String(req.body.locality).trim().slice(0, 190) : null) : undefined
  };

  const fields = Object.entries(updates).filter(([, value]) => value !== undefined);
  if (fields.length) {
    try {
      await pool.execute(
        `UPDATE products SET ${fields.map(([key]) => `${key} = ?`).join(", ")} WHERE id = ?`,
        [...fields.map(([, value]) => value), req.params.id]
      );
      if (
        req.file &&
        product.image_url &&
        product.image_url.startsWith("/uploads/") &&
        product.image_url !== updates.image_url
      ) {
        const [usage] = await pool.execute(
          "SELECT COUNT(*) AS count FROM products WHERE image_url = ? AND id != ?",
          [product.image_url, req.params.id]
        );
        if ((usage[0]?.count || 0) === 0) {
          deleteUploadedImagePair(product.image_url);
        }
      }
    } catch (err) {
      if (req.file) {
        deleteUploadedImagePair(req.file.path);
      }
      throw err;
    }
  }

  clearHotCache();
  return success(res, "Product updated successfully", await findProductById(req.params.id, true));
});

const deleteProduct = asyncHandler(async (req, res) => {
  const productId = req.params.id;
  const product = await findProductById(productId, true);
  if (!product) throw new AppError("Product not found", 404);

  // If already deleted
  if (product.status === "deleted") {
    throw new AppError("Product has already been deleted", 404);
  }

  const seller = await findSellerByUserId(req.user.id);
  const isOwner = Boolean(seller && Number(product.seller_id) === Number(seller.id));
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isAdmin) {
    auditLogger.logEvent("PRODUCT_DELETE_FORBIDDEN", req, {
      userId: req.user.id,
      severity: "HIGH",
      details: {
        productId,
        attemptedByUserId: req.user.id,
        actualSellerId: product.seller_id,
        reason: "Unauthorized attempt to delete product owned by another seller"
      }
    });
    throw new AppError("You do not have permission to delete this product", 403);
  }

  const deletedAt = new Date();
  const deletedBy = req.user.id;
  const deletionReason = (req.body && req.body.reason) ? String(req.body.reason).trim().slice(0, 255) : "SELLER_DELETED";

  // Soft delete: update status, deleted_at, deleted_by, deletion_reason (preserves order history)
  await pool.execute(
    "UPDATE products SET status = 'deleted', deleted_at = UTC_TIMESTAMP(), deleted_by = ?, deletion_reason = ? WHERE id = ?",
    [deletedBy, deletionReason, productId]
  );

  clearHotCache();

  // Audit event logging with complete required metadata
  auditLogger.logEvent("PRODUCT_DELETED", req, {
    userId: req.user.id,
    severity: "INFO",
    details: {
      action: "PRODUCT_DELETED",
      productId: product.id,
      productItemId: product.product_item_id || `PRD-${product.id}`,
      productName: product.name,
      sellerId: product.seller_id,
      sellerName: product.seller_name || (seller && seller.business_name) || "Seller",
      sellerEmail: req.user.email || null,
      deletedByUserId: req.user.id,
      deletedByRole: req.user.role,
      originalCreatedAt: product.created_at,
      deletedAt: deletedAt.toISOString(),
      deletionDate: deletedAt.toISOString().slice(0, 10),
      deletionTime: deletedAt.toISOString().slice(11, 19),
      deletionReason,
      categoryName: product.category_name,
      sellingPrice: product.selling_price,
      mrp: product.mrp,
      location: {
        country: product.country || "India",
        state: product.state,
        district: product.district,
        city: product.city,
        locality: product.locality
      },
      imageUrl: product.image_url || null,
      deletionResult: "SUCCESS"
    }
  });

  return success(res, "Item deleted successfully.", {
    id: product.id,
    product_item_id: product.product_item_id || `PRD-${product.id}`,
    name: product.name,
    status: "deleted",
    deleted_at: deletedAt.toISOString(),
    deleted_by: deletedBy
  });
});

const updateInventory = asyncHandler(async (req, res) => {
  const seller = await requireApprovedSeller(req.user);
  const stockQuantity = Number(req.body.stockQuantity);
  if (Number.isNaN(stockQuantity) || !Number.isInteger(stockQuantity) || stockQuantity < 0) {
    throw new AppError("Stock quantity must be a non-negative integer", 400);
  }

  const [existingProduct] = await pool.execute("SELECT status FROM products WHERE id = ? AND seller_id = ?", [req.params.id, seller.id]);
  if (!existingProduct[0] || existingProduct[0].status === "deleted") throw new AppError("Product not found", 404);
  if (existingProduct[0].status === "blocked") {
    throw new AppError("Blocked product cannot be modified", 403);
  }

  let status = req.body.status;
  if (!status) {
    if (stockQuantity === 0 && existingProduct[0].status !== "inactive") {
      status = "out_of_stock";
    } else if (stockQuantity > 0 && existingProduct[0].status === "out_of_stock") {
      status = "active";
    } else {
      status = existingProduct[0].status;
    }
  }
  const [result] = await pool.execute(
    "UPDATE products SET stock_quantity = ?, low_stock_threshold = COALESCE(?, low_stock_threshold), status = ? WHERE id = ? AND seller_id = ?",
    [stockQuantity, req.body.lowStockThreshold !== undefined ? Number(req.body.lowStockThreshold) : null, status, req.params.id, seller.id]
  );
  if (!result.affectedRows) throw new AppError("Product not found", 404);

  clearHotCache();
  return success(res, "Inventory updated successfully", await findProductById(req.params.id, true));
});

const sellerDashboard = asyncHandler(async (req, res) => {
  const seller = await requireSeller(req.user.id);
  const [[productStats], [orderStats], [lowStock]] = await Promise.all([
    pool.execute("SELECT COUNT(*) AS totalProducts, SUM(stock_quantity) AS totalStock FROM products WHERE seller_id = ? AND status != 'deleted'", [seller.id]),
    pool.execute("SELECT COUNT(*) AS totalOrders, COALESCE(SUM(grand_total), 0) AS totalSales FROM orders WHERE seller_id = ?", [seller.id]),
    pool.execute("SELECT id, name, stock_quantity, low_stock_threshold FROM products WHERE seller_id = ? AND status != 'deleted' AND stock_quantity <= low_stock_threshold ORDER BY stock_quantity ASC LIMIT 10", [seller.id])
  ]);

  return success(res, "Seller dashboard fetched successfully", {
    seller,
    stats: {
      totalProducts: productStats[0].totalProducts,
      totalStock: productStats[0].totalStock || 0,
      totalOrders: orderStats[0].totalOrders,
      totalSales: orderStats[0].totalSales
    },
    lowStock: lowStock
  });
});

const listSellerProducts = asyncHandler(async (req, res) => {
  const seller = await requireSeller(req.user.id);
  const { page, limit } = getPagination(req.query);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  const safePage = Math.max(1, Number(page) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const includeDeleted = req.query.includeDeleted === 'true';
  const statusFilter = includeDeleted ? "1=1" : "p.status != 'deleted'";

  const [[count], [rows]] = await Promise.all([
    pool.query(`SELECT COUNT(*) AS total FROM products p WHERE p.seller_id = ? AND ${statusFilter}`, [seller.id]),
    pool.query(
      `SELECT p.*,
              s.business_name AS seller_name,
              s.contact_phone AS seller_phone,
              s.address_line1 AS seller_address,
              s.latitude AS seller_latitude,
              s.longitude AS seller_longitude
       FROM products p
       JOIN sellers s ON s.id = p.seller_id
       WHERE p.seller_id = ? AND ${statusFilter}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [seller.id, safeLimit, safeOffset]
    )
  ]);
  return success(res, "Seller products fetched successfully", rows, 200, buildMeta(count[0].total, safePage, safeLimit));
});

module.exports = {
  upsertSellerProfile,
  getSellerProfile,
  uploadProductImage,
  addProduct,
  editProduct,
  deleteProduct,
  updateInventory,
  sellerDashboard,
  listSellerProducts
};
