const express = require("express");
const compression = require("compression");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");
const env = require("./config/env");
const { pool } = require("./config/db");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { trafficMonitor } = require("./middleware/trafficMonitor");
const { apiGateway } = require("./middleware/apiGateway");
const { inputSanitizerMiddleware } = require("./security/inputSanitizer");
const { authLimiter } = require("./middleware/rateLimitMiddleware");
const { getAllBreakerSnapshots } = require("./utils/circuitBreaker");
const { appCache } = require("./utils/cache");
const validate = require("./middleware/validateMiddleware");
const authValidators = require("./validators/authValidators");
const authController = require("./controllers/authController");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const productRoutes = require("./routes/productRoutes");
const sellerRoutes = require("./routes/sellerRoutes");
const orderRoutes = require("./routes/orderRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const adminRoutes = require("./routes/adminRoutes");
const securityRoutes = require("./routes/securityRoutes");
const mcpRoutes = require("./routes/mcpRoutes");
const locationRoutes = require("./routes/locationRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const contactRoutes = require("./routes/contactRoutes");

const cookieParser = require("cookie-parser");

const app = express();

app.disable("x-powered-by");
// Trust proxy configured centrally via env.trustProxyHops
app.set("trust proxy", env.trustProxyHops);

app.use(helmet({
  // Required by Google Identity Services (/gsi/transform) popup flow so the OAuth popup retains window.opener
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  crossOriginResourcePolicy: { policy: "cross-origin" },
  hsts: {
    maxAge: 63072000,
    includeSubDomains: true,
    preload: true
  },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // Production Vite bundle & Google Sign-In use external module/HTTPS scripts only (no inline executable scripts)
      scriptSrc: ["'self'", "https://accounts.google.com", "https://apis.google.com"],
      // style-src retains 'unsafe-inline' for React style={{}} props and Framer Motion runtime styles, plus Google GSI stylesheet
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://accounts.google.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: ["'self'", "https://accounts.google.com"],
      frameSrc: ["https://accounts.google.com"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  xFrameOptions: { action: "deny" },
  xContentTypeOptions: true,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" }
}));

function isLocalDevOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(origin);
}

app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }
    if (env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    if (env.nodeEnv !== "production" && isLocalDevOrigin(origin)) {
      return callback(null, true);
    }
    const err = new Error(`Origin not allowed by CORS: ${origin}`);
    err.status = 403;
    return callback(err);
  },
  credentials: true,
  methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Accept",
    "X-Bylot-Handshake",
    "X-Request-Id",
    "x-client-platform",
    "x-api-key"
  ]
}));

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
app.use(cookieParser());
app.use(inputSanitizerMiddleware);
app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));

// Lightweight traffic monitor
app.use(trafficMonitor);

// HTTP Compression (gzip / deflate) for API and asset responses
app.use(compression({
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers["x-no-compression"]) return false;
    return compression.filter(req, res);
  }
}));

// Uploads static directory - static files served with security headers and caching
app.use("/uploads", (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", "inline");
  res.setHeader("Cache-Control", "public, max-age=604800, immutable");
  next();
}, express.static(path.resolve(process.cwd(), env.uploadDir), {
  maxAge: "7d",
  etag: true,
  dotfiles: "deny"
}));

// Liveness probe (process up, no DB dependency)
app.get(["/health/live", "/api/health/live", "/api/v1/health/live"], (req, res) => {
  res.json({
    success: true,
    message: "Bylot API process is live",
    data: {
      status: "up",
      uptimeSeconds: Math.floor(process.uptime())
    }
  });
});

// Readiness / Health check endpoints - verifies process, DB connectivity, and circuit status
app.get(["/health", "/api/health", "/api/v1/health", "/ready", "/api/ready", "/api/v1/ready", "/health/ready", "/api/health/ready", "/api/v1/health/ready"], async (req, res) => {
  try {
    const connection = await pool.getConnection();
    try {
      await connection.ping();
      res.json({
        success: true,
        message: "Bylot API and Database are healthy",
        data: {
          status: "up",
          database: "connected",
          circuits: getAllBreakerSnapshots(),
          cache: appCache.getStats()
        }
      });
    } finally {
      connection.release();
    }
  } catch {
    res.status(503).json({
      success: false,
      message: "Database connection unavailable",
      data: {
        status: "down",
        database: "disconnected",
        circuits: getAllBreakerSnapshots()
      }
    });
  }
});

app.get(["/health/db", "/api/health/db", "/api/v1/health/db"], async (req, res) => {
  try {
    const connection = await pool.getConnection();
    try {
      await connection.ping();
      res.json({
        success: true,
        message: "Database connection healthy",
        data: { status: "up" }
      });
    } finally {
      connection.release();
    }
  } catch {
    res.status(503).json({
      success: false,
      message: "Database connection unavailable",
      data: { status: "down" }
    });
  }
});

// Unified API Gateway middleware covering all /api and /mcp routes (correlation ID, timing, no-store default, rate limits)
app.use(["/api", "/mcp"], apiGateway);

// Public config endpoint - safe, non-blocking, returns only safe public keys
app.get(["/api/config", "/api/v1/config"], (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({
    success: true,
    data: {
      googleClientId: env.googleClientId || ""
    }
  });
});

// Direct authentication aliases for frontend compatibility (both /api and /api/v1)
app.post(["/api/register", "/api/v1/register"], authLimiter, authValidators.register, validate, authController.register);
app.post(["/api/login", "/api/v1/login"], authLimiter, authValidators.login, validate, authController.login);

const seoRoutes = require("./routes/seoRoutes");

// API & Dynamic SEO Routes (both canonical /api/v1/* and backward-compatible /api/*)
app.use("/", seoRoutes);
app.use(["/api/seo", "/api/v1/seo"], seoRoutes);
app.use(["/api/auth", "/api/v1/auth"], authRoutes);
app.use(["/api/users", "/api/v1/users"], userRoutes);
app.use(["/api/products", "/api/v1/products"], productRoutes);
app.use(["/api/items", "/api/v1/items"], productRoutes);
app.use(["/api/sellers", "/api/v1/sellers"], sellerRoutes);
app.use(["/api/orders", "/api/v1/orders"], orderRoutes);
app.use(["/api/categories", "/api/v1/categories"], categoryRoutes);
app.use(["/api/notifications", "/api/v1/notifications"], notificationRoutes);
app.use(["/api/admin", "/api/v1/admin"], adminRoutes);
app.use(["/api/security", "/api/v1/security"], securityRoutes);
app.use(["/api/locations", "/api/v1/locations"], locationRoutes);
app.use(["/api/feedback", "/api/v1/feedback"], feedbackRoutes);
app.use(["/api/contact", "/api/v1/contact"], contactRoutes);
app.use("/mcp", mcpRoutes);

// Strictly deny direct web access to private storage (reports, keys, evidence archives)
app.use(["/private", "/private/*"], (req, res) => {
  res.status(403).json({
    success: false,
    message: "Direct access to private archives is forbidden"
  });
});

const { validateAndGetPageSeo, renderHtmlWithSeo } = require("./services/seoRenderer");

// Serve built React frontend in production with caching & SSR route validation
const candidateDistPaths = [
  process.env.FRONTEND_DIST,
  path.resolve(__dirname, "..", "bylot", "dist"),
  path.resolve("/bylot/dist")
].filter(Boolean);
const frontendDist = candidateDistPaths.find(p => fs.existsSync(p));
if (frontendDist && fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist, {
    maxAge: "1d",
    etag: true,
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".html") || filePath.endsWith(`${path.sep}sw.js`)) {
        res.setHeader("Cache-Control", "no-cache");
      }
    }
  }));
}

// Locate HTML template for SSR route validation: dist/index.html if built, fallback to bylot/index.html
const candidateTemplatePaths = [
  frontendDist ? path.join(frontendDist, "index.html") : null,
  path.resolve(__dirname, "..", "bylot", "dist", "index.html"),
  path.resolve(__dirname, "..", "bylot", "index.html")
].filter(Boolean);
const indexHtmlPath = candidateTemplatePaths.find(p => fs.existsSync(p));
const hasBuiltLocalDistHtml = Boolean(
  frontendDist && fs.existsSync(path.join(frontendDist, "index.html"))
);

let cachedRemoteHtml = { html: null, fetchedAt: 0 };
const REMOTE_TEMPLATE_TTL_MS = 30 * 1000;

async function resolveHtmlTemplate() {
  if (hasBuiltLocalDistHtml && fs.existsSync(indexHtmlPath)) {
    return fs.readFileSync(indexHtmlPath, "utf8");
  }
  const internalFrontendUrl = (process.env.FRONTEND_INTERNAL_URL || "").trim().replace(/\/+$/, "");
  if (internalFrontendUrl) {
    const now = Date.now();
    if (cachedRemoteHtml.html && now - cachedRemoteHtml.fetchedAt < REMOTE_TEMPLATE_TTL_MS) {
      return cachedRemoteHtml.html;
    }
    try {
      const resp = await fetch(`${internalFrontendUrl}/index.html`, {
        signal: AbortSignal.timeout(2000)
      });
      if (resp.ok) {
        const text = await resp.text();
        if (text && text.includes("<html")) {
          cachedRemoteHtml = { html: text, fetchedAt: now };
          return text;
        }
      }
    } catch {
      if (cachedRemoteHtml.html) return cachedRemoteHtml.html;
    }
  }
  if (indexHtmlPath && fs.existsSync(indexHtmlPath)) {
    return fs.readFileSync(indexHtmlPath, "utf8");
  }
  return fallbackHtmlTemplate;
}

const fallbackHtmlTemplate = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Bylot</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

app.get("*", async (req, res, next) => {
  if (
    req.path.startsWith("/api") ||
    req.path.startsWith("/uploads") ||
    req.path.startsWith("/private") ||
    req.path.startsWith("/health") ||
    req.path.startsWith("/mcp") ||
    req.path.includes("/.") ||
    req.path.endsWith(".env") ||
    req.path.endsWith(".key") ||
    req.path.endsWith(".pem") ||
    /\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|map|webp|avif|json|txt|xml)$/i.test(req.path)
  ) {
    return next();
  }

  try {
    const template = await resolveHtmlTemplate();
    const { status, ...seoOptions } = await validateAndGetPageSeo(req.path, req.query);
    const renderedHtml = renderHtmlWithSeo(template, seoOptions);

    res.status(status).setHeader("Content-Type", "text/html; charset=UTF-8");
    res.setHeader("Cache-Control", status === 200 ? "public, max-age=300" : "no-cache, no-store, must-revalidate");
    res.send(renderedHtml);
  } catch (err) {
    next(err);
  }
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
