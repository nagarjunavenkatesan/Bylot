const { pool } = require("../config/db");
const { success } = require("../utils/apiResponse");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { getPagination, buildMeta } = require("../utils/pagination");

const NOTIFICATION_COLUMNS = "id, user_id, title, message, type, channel, data, read_at, created_at";

const getNotifications = asyncHandler(async (req, res) => {
  const { page, limit } = getPagination(req.query);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 50);
  const safePage = Math.max(1, Number(page) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const [[count], [rows]] = await Promise.all([
    pool.execute("SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? OR user_id IS NULL", [req.user.id]),
    pool.execute(
      `SELECT ${NOTIFICATION_COLUMNS} FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [req.user.id, safeLimit, safeOffset]
    )
  ]);
  return success(res, "Notifications fetched successfully", rows, 200, buildMeta(count[0].total, safePage, safeLimit));
});

const sendNotification = asyncHandler(async (req, res) => {
  const { userId = null, title, message, type = "system", channel = "in_app", data = null } = req.body;
  const targetUserId = userId !== undefined && userId !== null ? Number(userId) : null;

  if (targetUserId !== null) {
    const [userRows] = await pool.execute("SELECT id FROM users WHERE id = ? LIMIT 1", [targetUserId]);
    if (!userRows[0]) {
      throw new AppError("Target user not found", 404);
    }
  }

  const [result] = await pool.execute(
    "INSERT INTO notifications (user_id, title, message, type, channel, data) VALUES (?, ?, ?, ?, ?, ?)",
    [targetUserId, title, message, type, channel, data ? JSON.stringify(data) : null]
  );
  const [rows] = await pool.execute(`SELECT ${NOTIFICATION_COLUMNS} FROM notifications WHERE id = ?`, [result.insertId]);
  return success(res, "Notification sent successfully", rows[0], 201);
});

module.exports = {
  getNotifications,
  sendNotification
};
