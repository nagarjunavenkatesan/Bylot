#!/usr/bin/env node
/**
 * Safely grant admin privileges to existing or pre-registered Google/email accounts
 * without altering existing passwords or Google OAuth links.
 * Usage: npm run promote-admin -- <email1> [email2 ...]
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const { pool } = require("../config/db");

const rawEmails = process.argv.slice(2).map((e) => String(e || "").trim().toLowerCase()).filter(Boolean);
const emails = Array.from(new Set(rawEmails));

if (emails.length === 0 || emails.some((e) => !e.includes("@"))) {
  console.error("Usage: npm run promote-admin -- <email1> [email2 ...]");
  process.exit(1);
}

async function promoteOne(email) {
  const [existing] = await pool.execute(
    "SELECT id, name, email, role, status FROM users WHERE email = ? LIMIT 1",
    [email]
  );

  let userId;
  if (existing[0]) {
    userId = existing[0].id;
    await pool.execute(
      `UPDATE users
       SET role = 'admin',
           status = 'active',
           email_verified_at = COALESCE(email_verified_at, CURRENT_TIMESTAMP)
       WHERE id = ?`,
      [userId]
    );
  } else {
    const displayName = email.split("@")[0] || "Bylot Administrator";
    const [ins] = await pool.execute(
      `INSERT INTO users (name, email, role, status, email_verified_at)
       VALUES (?, ?, 'admin', 'active', CURRENT_TIMESTAMP)`,
      [displayName, email]
    );
    userId = ins.insertId;
  }

  await pool.execute(
    "INSERT INTO admin (user_id, permissions) VALUES (?, JSON_OBJECT('all', true)) ON DUPLICATE KEY UPDATE permissions = VALUES(permissions)",
    [userId]
  );

  console.log(`Admin role active for: ${email} (user id: ${userId})`);
}

async function main() {
  for (const email of emails) {
    await promoteOne(email);
  }
  await pool.end();
}

main().catch(async (err) => {
  console.error("[PROMOTE-ADMIN] Error:", err.message || err);
  try {
    await pool.end();
  } catch {
    // ignore pool close error
  }
  process.exit(1);
});
