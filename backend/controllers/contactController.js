const asyncHandler = require("../utils/asyncHandler");
const { success, error } = require("../utils/apiResponse");
const auditLogger = require("../security/auditLogger");
const { sendAlertEmail } = require("../services/emailService");
const {
  appendContactMessage,
  listContactMessages,
  markContactMessageRead,
  deleteContactMessage,
  deleteContactMessagesByIds
} = require("../services/contactStorageService");

const submitContactMessage = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.body;

  const saved = await appendContactMessage({
    name,
    email,
    subject,
    message,
    userId: req.user?.id || null,
    userRole: req.user?.role || "guest",
    clientIp: req.ip || null
  });

  auditLogger.logEvent("CONTACT_MESSAGE_SUBMITTED", req, {
    userId: req.user?.id || null,
    severity: "INFO",
    details: `Contact message ${saved.id} recorded`
  });

  // Best-effort email alert when SMTP is configured; never fails the submission if SMTP is unset
  sendAlertEmail(
    `Contact Inquiry (${saved.id}): ${saved.subject}`,
    `From: ${saved.name} <${saved.email}>\nRef: ${saved.id}\n\n${saved.message}`
  ).catch(() => {});

  return success(
    res,
    "Thank you! Your message has been received by the Bylot team.",
    {
      id: saved.id,
      name: saved.name,
      email: saved.email,
      subject: saved.subject,
      createdAt: saved.createdAt
    },
    201
  );
});

const getContactMessages = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status.trim() : null;
  const limit = req.query.limit ? Number(req.query.limit) : 200;

  const result = await listContactMessages({ search, status, limit });
  return success(res, "Contact messages fetched successfully", result);
});

const markContactMessageAsRead = asyncHandler(async (req, res) => {
  const result = await markContactMessageRead(req.params.id);
  if (!result) {
    return error(res, "Contact message not found", 404);
  }
  return success(res, "Contact message marked as read", result);
});

const deleteSingleContactMessage = asyncHandler(async (req, res) => {
  const result = await deleteContactMessage(req.params.id);
  if (!result) {
    return error(res, "Contact message not found", 404);
  }

  auditLogger.logEvent("ADMIN_CONTACT_MESSAGE_DELETED", req, {
    userId: req.user?.id || null,
    severity: "INFO",
    details: `Deleted contact message ${req.params.id}`
  });

  return success(res, "Contact message deleted", result);
});

const deleteSelectedContactMessages = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (ids.length === 0) {
    return error(res, "Select at least one message to delete", 400);
  }

  const result = await deleteContactMessagesByIds(ids);

  auditLogger.logEvent("ADMIN_CONTACT_MESSAGES_BULK_DELETED", req, {
    userId: req.user?.id || null,
    severity: "INFO",
    details: `Deleted ${result.deletedCount} selected contact message(s)`
  });

  return success(
    res,
    `Deleted ${result.deletedCount} contact message(s)`,
    result
  );
});

module.exports = {
  submitContactMessage,
  getContactMessages,
  markContactMessageAsRead,
  deleteSingleContactMessage,
  deleteSelectedContactMessages
};
