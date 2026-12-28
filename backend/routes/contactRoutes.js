const express = require("express");
const { body } = require("express-validator");
const controller = require("../controllers/contactController");
const validate = require("../middleware/validateMiddleware");
const { optionalAuthenticate } = require("../middleware/authMiddleware");
const { feedbackLimiter } = require("../middleware/rateLimitMiddleware");

const router = express.Router();

const contactValidators = [
  body("name")
    .isString()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters"),
  body("email")
    .isEmail()
    .withMessage("Enter a valid email address")
    .normalizeEmail(),
  body("subject")
    .isString()
    .trim()
    .isLength({ min: 2, max: 150 })
    .withMessage("Subject must be between 2 and 150 characters"),
  body("message")
    .isString()
    .trim()
    .isLength({ min: 5, max: 2000 })
    .withMessage("Message must be between 5 and 2000 characters")
];

router.post("/", feedbackLimiter, optionalAuthenticate, contactValidators, validate, controller.submitContactMessage);

module.exports = router;
