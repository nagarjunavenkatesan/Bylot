const asyncHandler = require("../utils/asyncHandler");
const { success } = require("../utils/apiResponse");
const auditLogger = require("../security/auditLogger");
const {
  appendFeedbackEntry,
  listFeedbackEntries
} = require("../services/feedbackStorageService");

const submitFeedback = asyncHandler(async (req, res) => {
  const {
    category,
    severity,
    subject,
    description,
    pageUrl,
    rating,
    name,
    email
  } = req.body;

  const normalizedCategory = category || "other";
  const cleanDescription = String(description).trim();
  const cleanSubject = subject && String(subject).trim()
    ? String(subject).trim()
    : cleanDescription.slice(0, 80);

  const saved = await appendFeedbackEntry({
    category: normalizedCategory,
    severity: normalizedCategory === "problem" ? (severity || "medium") : (severity || "low"),
    subject: cleanSubject,
    description: cleanDescription,
    pageUrl: pageUrl ? String(pageUrl).trim() : null,
    rating: rating !== undefined && rating !== null && rating !== "" ? Number(rating) : null,
    name: name ? String(name).trim() : (req.user?.name || null),
    email: email ? String(email).trim().toLowerCase() : (req.user?.email || null),
    userId: req.user?.id || null,
    userRole: req.user?.role || "guest",
    userAgent: req.get("user-agent") || null,
    clientIp: req.ip || null
  });

  auditLogger.logEvent("FEEDBACK_SUBMITTED", req, {
    userId: req.user?.id || null,
    severity: "INFO",
    details: `Feedback ${saved.id} (${saved.category}) recorded`
  });

  return success(
    res,
    "Thank you! Your feedback has been recorded.",
    {
      id: saved.id,
      category: saved.category,
      severity: saved.severity,
      subject: saved.subject,
      createdAt: saved.createdAt
    },
    201
  );
});

const getFeedbackSubmissions = asyncHandler(async (req, res) => {
  const category = typeof req.query.category === "string" && req.query.category.trim()
    ? req.query.category.trim()
    : null;
  const limit = req.query.limit ? Number(req.query.limit) : 100;
  const entries = await listFeedbackEntries({ category, limit });
  return success(res, "Feedback submissions fetched successfully", entries);
});

module.exports = {
  submitFeedback,
  getFeedbackSubmissions
};
