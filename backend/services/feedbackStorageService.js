const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_FEEDBACK_FILE = path.resolve(__dirname, "..", "private", "feedback", "feedback-submissions.json");

let writeQueue = Promise.resolve();

function getFeedbackStoragePath() {
  const configured = (process.env.FEEDBACK_STORAGE_FILE || "").trim();
  if (configured) {
    return path.resolve(configured);
  }
  return DEFAULT_FEEDBACK_FILE;
}

async function readFeedbackFile(filePath) {
  try {
    const raw = await fs.promises.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function writeFeedbackFileAtomically(filePath, entries) {
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tempPath, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
  await fs.promises.rename(tempPath, filePath);
}

/**
 * Appends one feedback/bug report record to the dedicated backend JSON file
 * using a serialized write queue so concurrent submissions never interleave.
 */
async function appendFeedbackEntry(entry) {
  const filePath = getFeedbackStoragePath();
  const record = {
    id: `FB-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    category: entry.category || "other",
    severity: entry.severity || "medium",
    subject: entry.subject,
    description: entry.description,
    pageUrl: entry.pageUrl || null,
    rating: entry.rating ?? null,
    name: entry.name || null,
    email: entry.email || null,
    userId: entry.userId ?? null,
    userRole: entry.userRole || "guest",
    userAgent: entry.userAgent ? String(entry.userAgent).slice(0, 200) : null,
    clientIp: entry.clientIp || null,
    status: "new",
    createdAt: new Date().toISOString()
  };

  const operation = writeQueue.then(async () => {
    const existing = await readFeedbackFile(filePath);
    existing.push(record);
    await writeFeedbackFileAtomically(filePath, existing);
    return record;
  });

  // Prevent a failed write from permanently stalling later writes in the queue
  writeQueue = operation.catch(() => {});
  return operation;
}

/**
 * Reads stored feedback entries newest-first for admin review.
 */
async function listFeedbackEntries({ category = null, limit = 100 } = {}) {
  await writeQueue;
  const filePath = getFeedbackStoragePath();
  const all = await readFeedbackFile(filePath);
  const filtered = category
    ? all.filter((item) => item && item.category === category)
    : all;
  const safeLimit = Math.min(Math.max(1, Number(limit) || 100), 500);
  return filtered.slice().reverse().slice(0, safeLimit);
}

module.exports = {
  getFeedbackStoragePath,
  appendFeedbackEntry,
  listFeedbackEntries
};
