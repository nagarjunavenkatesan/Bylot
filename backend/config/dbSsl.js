const fs = require("fs");
const path = require("path");

/**
 * Builds MySQL2 TLS / connection security options for both local MySQL 8
 * and remote/separate-server managed MySQL 8 instances.
 */
function buildDbSecurityOptions(host = process.env.DB_HOST, isProduction = process.env.NODE_ENV === "production") {
  const sslEnabled = String(process.env.DB_SSL || "").trim().toLowerCase() === "true";
  if (sslEnabled) {
    const rejectUnauthorized = String(process.env.DB_SSL_REJECT_UNAUTHORIZED || "true").trim().toLowerCase() !== "false";
    const ssl = { rejectUnauthorized };
    const rawCa = (process.env.DB_SSL_CA || "").trim();
    if (rawCa) {
      if (rawCa.startsWith("-----BEGIN")) {
        ssl.ca = rawCa.replace(/\\n/g, "\n");
      } else {
        const resolvedCaPath = path.resolve(rawCa);
        if (!fs.existsSync(resolvedCaPath)) {
          throw new Error(`[FATAL] DB_SSL_CA file not found: ${resolvedCaPath}`);
        }
        ssl.ca = fs.readFileSync(resolvedCaPath, "utf8");
      }
    }
    return { ssl };
  }

  const normalizedHost = String(host || "localhost").trim().toLowerCase();
  const isLocalHost = ["localhost", "127.0.0.1", "::1", "mysql"].includes(normalizedHost);
  const allowPublicKeyRetrieval =
    String(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || "").trim().toLowerCase() === "true" ||
    (!isProduction && isLocalHost);

  return allowPublicKeyRetrieval ? { allowPublicKeyRetrieval: true } : {};
}

module.exports = {
  buildDbSecurityOptions
};
