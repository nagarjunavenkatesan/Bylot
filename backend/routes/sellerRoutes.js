const express = require("express");
const controller = require("../controllers/sellerController");
const validate = require("../middleware/validateMiddleware");
const { authenticate, authorize } = require("../middleware/authMiddleware");
const { upload, processUploadedImage, checkUploadQuota } = require("../middleware/uploadMiddleware");
const { uploadLimiter } = require("../middleware/rateLimitMiddleware");
const validators = require("../validators/productValidators");
const sellerValidators = require("../validators/sellerValidators");
const orderValidators = require("../validators/orderValidators");
const orderController = require("../controllers/orderController");

const router = express.Router();

router.use(authenticate);
router.get("/profile", controller.getSellerProfile);
router.post("/profile", sellerValidators.upsertProfile, validate, controller.upsertSellerProfile);

// Image upload - direct listing enabled for active users, sellers, and admins with per-user rate limit & daily quota
router.post("/uploads/product-image", authorize("customer", "seller", "admin"), uploadLimiter, checkUploadQuota, upload.single("productImage"), processUploadedImage, controller.uploadProductImage);

// Product management
router.get("/dashboard", authorize("seller", "admin"), controller.sellerDashboard);
router.get("/products", authorize("seller", "admin"), controller.listSellerProducts);
router.post("/products", authorize("customer", "seller", "admin"), uploadLimiter, checkUploadQuota, upload.single("image"), processUploadedImage, validators.createProduct, validate, controller.addProduct);
router.put("/products/:id", authorize("customer", "seller", "admin"), uploadLimiter, checkUploadQuota, upload.single("image"), processUploadedImage, validators.productId, validators.updateProduct, validate, controller.editProduct);
router.delete("/products/:id", authorize("customer", "seller", "admin"), validators.productId, validate, controller.deleteProduct);

// Order management for sellers
router.get("/orders", authorize("seller", "admin"), orderController.getSellerOrders);
router.patch("/orders/:id/status", authorize("seller", "admin"), orderValidators.updateSellerOrderStatus, validate, orderController.updateSellerOrderStatus);
router.put("/orders/:id/status", authorize("seller", "admin"), orderValidators.updateSellerOrderStatus, validate, orderController.updateSellerOrderStatus);

module.exports = router;
