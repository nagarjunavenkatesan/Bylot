const http = require("http");
const https = require("https");
const fs = require("fs");
const app = require("./app");
const env = require("./config/env");
const { pool, pingDatabase } = require("./config/db");
const { startCachePrewarmer, stopCachePrewarmer } = require("./controllers/productController");

let serverInstance = null;

function gracefulShutdown(err) {
  console.error("FATAL PROCESS ERROR:", err);
  if (serverInstance) {
    serverInstance.close(() => {
      console.error("Server closed due to fatal error. Exiting process.");
      process.exit(1);
    });
    // Force exit if close hangs
    setTimeout(() => process.exit(1), 5000).unref();
  } else {
    process.exit(1);
  }
}

// Process safety handlers — exit non-zero on fatal errors so supervisor/docker can restart cleanly
process.on("uncaughtException", (err) => {
  gracefulShutdown(err);
});

process.on("unhandledRejection", (reason) => {
  gracefulShutdown(reason instanceof Error ? reason : new Error(String(reason)));
});

async function closeAllResources(signal) {
  console.log(`${signal} signal received: closing HTTP server and DB pool`);
  stopCachePrewarmer();
  const closePool = () => pool.end().catch(() => {});
  if (serverInstance) {
    serverInstance.close(async () => {
      await closePool();
      console.log("HTTP server and DB pool closed.");
      process.exit(0);
    });
    setTimeout(async () => {
      await closePool();
      process.exit(0);
    }, 5000).unref();
  } else {
    await closePool();
    process.exit(0);
  }
}

process.on("SIGTERM", () => closeAllResources("SIGTERM"));
process.on("SIGINT", () => closeAllResources("SIGINT"));

async function start() {
  try {
    await pingDatabase();
    console.log("MySQL Database connected successfully.");
  } catch (dbErr) {
    if (env.nodeEnv === "production") {
      console.error("[FATAL] Database connection failed in production. Refusing to start:", dbErr.message);
      process.exit(1);
    } else {
      console.warn("Database connection warning (development mode):", dbErr.message);
    }
  }

  const hasPassenger = typeof globalThis.PhusionPassenger !== "undefined";
  if (hasPassenger && typeof globalThis.PhusionPassenger.configure === "function") {
    globalThis.PhusionPassenger.configure({ autoInstall: false });
  }
  const listenTarget = hasPassenger ? "passenger" : env.port;

  const useHttps = process.env.NODE_USE_HTTPS === "true";
  const keyPath = process.env.TLS_KEY_PATH;
  const certPath = process.env.TLS_CERT_PATH;

  if (!hasPassenger && useHttps && keyPath && certPath && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    const httpsOptions = {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
    serverInstance = https.createServer(httpsOptions, app).listen(listenTarget, () => {
      console.log(`Bylot API running with TLS on https://localhost:${listenTarget}`);
      if (env.nodeEnv !== "test") {
        startCachePrewarmer();
      }
    });
  } else {
    serverInstance = http.createServer(app).listen(listenTarget, () => {
      const displayTarget = hasPassenger ? "cPanel Phusion Passenger" : `http://localhost:${listenTarget}`;
      console.log(`Bylot API running on ${displayTarget} (Environment: ${env.nodeEnv}, Trust Proxy Hops: ${env.trustProxyHops})`);
      if (env.nodeEnv !== "test") {
        startCachePrewarmer();
      }
    });
  }
}

start().catch((err) => {
  console.error("Failed to start Bylot API", err);
  process.exit(1);
});

module.exports = app;
