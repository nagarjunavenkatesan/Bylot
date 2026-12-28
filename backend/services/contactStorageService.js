const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_CONTACT_FILE = path.resolve(__dirname, "..", "private", "contact", "contact-messages.json");

let writeQueue = Promise.resolve();

function getContactStoragePath() {
  const configured = (process.env.CONTACT_STORAGE_FILE || "").trim();
  if (configured) {
    return path.resolve(configured);
  }
  return DEFAULT_CONTACT_FILE;
}

async function readContactFile(filePath) {
  try {
    const raw = await fs.promises.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function writeContactFileAtomically(filePath, entries) {
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tempPath, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
  await fs.promises.rename(tempPath, filePath);
}

function enqueueMutation(fn) {
  const operation = writeQueue.then(fn);
  writeQueue = operation.catch(() => {});
  return operation;
}

async function appendContactMessage(entry) {
  const filePath = getContactStoragePath();
  const record = {
    id: `MSG-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    name: String(entry.name || "").trim(),
    email: String(entry.email || "").trim().toLowerCase(),
    subject: String(entry.subject || "").trim(),
    message: String(entry.message || "").trim(),
    userId: entry.userId ?? null,
    userRole: entry.userRole || "guest",
    clientIp: entry.clientIp || null,
    status: "unread",
    createdAt: new Date().toISOString(),
    readAt: null
  };

  return enqueueMutation(async () => {
    const existing = await readContactFile(filePath);
    existing.push(record);
    await writeContactFileAtomically(filePath, existing);
    return record;
  });
}

async function listContactMessages({ search = "", status = null, limit = 200 } = {}) {
  await writeQueue;
  const filePath = getContactStoragePath();
  const all = await readContactFile(filePath);

  const unreadCount = all.filter((m) => m && m.status !== "read").length;
  const normalizedStatus = status ? String(status).trim().toLowerCase() : null;
  const q = String(search || "").trim().toLowerCase();

  let filtered = all.slice().reverse();
  if (normalizedStatus === "unread" || normalizedStatus === "read") {
    filtered = filtered.filter((m) => (m?.status === "read" ? "read" : "unread") === normalizedStatus);
  }
  if (q) {
    filtered = filtered.filter((m) =>
      [m?.id, m?.name, m?.email, m?.subject, m?.message]
        .some((field) => String(field || "").toLowerCase().includes(q))
    );
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 200), 500);
  return {
    messages: filtered.slice(0, safeLimit),
    total: all.length,
    unreadCount
  };
}

async function markContactMessageRead(id) {
  const filePath = getContactStoragePath();
  const targetId = String(id || "").trim();
  if (!targetId) return null;

  return enqueueMutation(async () => {
    const existing = await readContactFile(filePath);
    const index = existing.findIndex((m) => m && m.id === targetId);
    if (index === -1) return null;

    if (existing[index].status !== "read") {
      existing[index] = {
        ...existing[index],
        status: "read",
        readAt: new Date().toISOString()
      };
      await writeContactFileAtomically(filePath, existing);
    }

    const unreadCount = existing.filter((m) => m && m.status !== "read").length;
    return { record: existing[index], unreadCount };
  });
}

async function deleteContactMessage(id) {
  const filePath = getContactStoragePath();
  const targetId = String(id || "").trim();
  if (!targetId) return null;

  return enqueueMutation(async () => {
    const existing = await readContactFile(filePath);
    const next = existing.filter((m) => m && m.id !== targetId);
    if (next.length === existing.length) return null;

    await writeContactFileAtomically(filePath, next);
    const unreadCount = next.filter((m) => m && m.status !== "read").length;
    return { deletedId: targetId, remainingTotal: next.length, unreadCount };
  });
}

async function deleteContactMessagesByIds(ids) {
  const filePath = getContactStoragePath();
  const idSet = new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || "").trim()).filter(Boolean));
  if (idSet.size === 0) {
    return { deletedCount: 0, remainingTotal: 0, unreadCount: 0 };
  }

  return enqueueMutation(async () => {
    const existing = await readContactFile(filePath);
    const next = existing.filter((m) => m && !idSet.has(m.id));
    const deletedCount = existing.length - next.length;
    if (deletedCount > 0) {
      await writeContactFileAtomically(filePath, next);
    }
    const unreadCount = next.filter((m) => m && m.status !== "read").length;
    return { deletedCount, remainingTotal: next.length, unreadCount };
  });
}

module.exports = {
  getContactStoragePath,
  appendContactMessage,
  listContactMessages,
  markContactMessageRead,
  deleteContactMessage,
  deleteContactMessagesByIds
};
