const express = require("express");
const { body } = require("express-validator");
const controller = require("../controllers/feedbackController");
const validate = require("../middleware/validateMiddleware");
const { optionalAuthenticate } = require("../middleware/authMiddleware");
const { feedbackLimiter } = require("../middleware/rateLimitMiddleware");

const router = express.Router();

const feedbackValidators = [
  body("category")
    .isIn(["problem", "improvement", "ui_ux", "performance", "account_login", "other"])
    .withMessage("Select a valid feedback category"),
  body("severity")
    .optional({ nullable: true, checkFalsy: true })
    .isIn(["low", "medium", "high"])
    .withMessage("Severity must be low, medium, or high"),
  body("subject")
    .isString()
    .trim()
    .isLength({ min: 3, max: 140 })
    .withMessage("Subject must be between 3 and 140 characters"),
  body("description")
    .isString()
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage("Description must be between 10 and 2000 characters"),
  body("pageUrl")
    .optional({ nullable: true, checkFalsy: true })
    .isString()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Page path/URL cannot exceed 300 characters"),
  body("rating")
    .optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1, max: 5 })
    .withMessage("Rating must be between 1 and 5"),
  body("name")
    .optional({ nullable: true, checkFalsy: true })
    .isString()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Name cannot exceed 100 characters"),
  body("email")
    .optional({ nullable: true, checkFalsy: true })
    .isEmail()
    .withMessage("Enter a valid email address")
    .normalizeEmail()
];

router.post("/", feedbackLimiter, optionalAuthenticate, feedbackValidators, validate, controller.submitFeedback);

module.exports = router;
