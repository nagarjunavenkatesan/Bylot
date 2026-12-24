const { body, param } = require("express-validator");

const orderId = [
  param("id").isInt({ min: 1 })
];

const createOrder = [
  body("sellerId").isInt({ min: 1 }),
  body("locationId").optional({ nullable: true }).isInt({ min: 1 }),
  body("items").isArray({ min: 1, max: 50 }).withMessage("Order items must contain between 1 and 50 line items"),
  body("items.*.productId").isInt({ min: 1 }),
  body("items.*.quantity").isInt({ min: 1, max: 1000 }),
  body("notes").optional({ nullable: true }).trim().isLength({ max: 1000 })
];

const cancelOrder = [
  body("reason").optional({ nullable: true }).trim().isLength({ max: 255 })
];

const updateSellerOrderStatus = [
  param("id").isInt({ min: 1 }),
  body("status").isString().trim().isLength({ min: 1, max: 32 }),
  body("reason").optional({ nullable: true }).trim().isLength({ max: 255 })
];

module.exports = {
  orderId,
  createOrder,
  cancelOrder,
  updateSellerOrderStatus
};
