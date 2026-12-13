# BYLOT UNIFIED PLATFORM — PHASE 1 & 2 ARCHITECTURE AUDIT REPORT

**Date:** 2026-12-12  
**Repository:** `c:\Users\HP\Music\Bylot-main\Bylot-main` (`nagarjunavenkatesan/Bylot`, branch `main`)  
**Target Launch:** January 2027  
**Status:** Phase 1 (Source Audit) & Phase 2 (Backend / Database / Integration Audit) Complete — Awaiting User Approval for Phase 3–8 Implementation  

---

## 1. Executive Audit Summary

| Component | Current Status | Key Findings |
| :--- | :--- | :--- |
| **React Website (`bylot/`)** | React 19 + Vite SPA (production-hardened, lint/unit/E2E tested) | Centralized `src/api/backendApi.js` exists, but **5 components/pages** bypass it with direct `fetch()` calls. `bylot/vercel.json` has SPA routing; `/api/*` rewrite awaits `api.bylot.in` target. |
| **Central Backend (`backend/`)** | Node 22 + Express 4 + MySQL2 (`161/161` Jest tests passing) | Clean MVC + Service + Security layering, AES-256-GCM archives, TOTP 2FA, two-phase product queries. **Missing `/api/v1/*` versioned mounts** (currently `/api/*` only) and **single-audience** Google OAuth verification (`env.googleClientId` only). |
| **MySQL Database (`backend/config/schema.sql` + `0001`–`0010`)** | 18 domain tables + `schema_migrations` | Strong FKs, indexes (`0004`, `0009`, `0010`), prepared statements, persistent `token_blacklist` & `refresh_tokens`, zero payment columns. Only single `products.image_url` exists (no `product_images` multi-photo table). |
| **Android App** | **MISSING from workspace** | No Android files (`build.gradle*`, `AndroidManifest.xml`, `.kt`, `.java`, or Flutter `pubspec.yaml`) exist in the current workspace. Historical `android-retrofit-example/` (Kotlin / Jetpack Compose + Retrofit) existed at commit `fda5f79` and was deleted in commit `3048f04`. |
| **Image Uploads (`uploadMiddleware.js`)** | Magic-byte + Sharp WebP + thumb generation + per-user quotas | Stores files on local disk (`uploads/products`, `uploads/profiles`) served at `/uploads/...`. Durable across container restarts via Docker volume (`uploads_data`), but **not shared across multiple hosts** without S3/R2 object storage. |
| **Secrets & Env Hygiene** | `.env` files git-ignored; `env.js` blocks weak prod secrets | Local `backend/.env` and `bylot/.env` exist on disk and were previously included in workspace archives — **all credentials require rotation** before launch (`reports/ROTATE_SECRETS_CHECKLIST.md`). |

---

## 2. Deliverable A — Existing Architecture Inventory

### 2.1 React Frontend (`bylot/`)
- **Entry & Routing (`src/App.jsx`):** React Router v7 routes for `/`, `/browse`, `/category/:slug`, `/location/:city/:category?`, `/product/:id`, `/seller/:id`, `/about`, `/contact`, `/terms`, `/privacy`, `/faq`, `/login`, `/register`, `/reset-password`, `/verify-email`, `/sell`, `/seller/orders`, `/profile`, `/edit-item/:id`, `/admin`, and `*` (`NotFound`).
- **Auth & Token Handling (`src/context/AuthContext.jsx`, `src/api/backendApi.js`):**
  - Stores short-lived JWT `accessToken` in memory (never `localStorage`), relies on `HttpOnly` `refreshToken` cookie at `/api/auth` with `X-Requested-With: bylot` CSRF header.
  - `apiRequest()` implements `AbortController` timeout (`15000ms`), `401` singleflight refresh retry (`silentRefresh()`), and `auth:expired` session cleanup.
- **Confirmed Frontend Gap (Direct `fetch()` Bypassing `backendApi.js`):**
  1. `bylot/src/pages/Sell.jsx` (`L73`, `L89`): calls `fetch()` directly for `/api/locations/states` and `/api/locations/states/:code/districts`.
  2. `bylot/src/pages/AdminPanel.jsx` (`L42`): defines custom `adminRequest()` calling `fetch()` without `401` silent refresh retry or timeout.
  3. `bylot/src/components/AdminTwoFactorSettings.jsx` (`L41`, `L70`, `L109`, `L147`): calls `fetch()` directly for 2FA status/setup/regenerate/disable without automatic token refresh or timeout.
  4. `bylot/src/components/AdminReportsTab.jsx` (`L126`): calls `fetch()` directly for binary report `.zip` download.
  5. `bylot/src/components/SecurityMcpDashboard.jsx` (`L18`, `L37`, `L52`): calls `fetch()` directly for `/api/security/status`, `/mcp/manifest`, `/mcp/tools/:toolName` without centralized auth/refresh headers (`Authorization` header omitted!).

### 2.2 Backend Architecture (`backend/`)
- **Core Stack (`app.js`, `server.js`):** Express 4, Helmet CSP/HSTS, CORS origin allowlist, Compression, Morgan logging, `cookieParser`, global `inputSanitizerMiddleware`, `apiGateway` (correlation `X-Request-Id`, `X-Response-Time`, tiered rate limits), `notFound`, `errorHandler`.
- **Route Surface Currently Mounted (unversioned `/api/*` only):**
  - `/api/auth` (`authRoutes.js`): register, verify-email (GET/POST), resend-verification, login, google-login, 2FA verify/setup/recovery, logout, refresh-token, forgot-password, reset-password.
  - `/api/users` (`userRoutes.js`): authenticated profile GET/PUT/POST/PATCH, profile image upload.
  - `/api/products` & `/api/items` (`productRoutes.js`): list, search, filter, discounts, near-expiry, nearby, details, report, delete.
  - `/api/sellers` (`sellerRoutes.js`): profile GET/POST, product-image upload, dashboard, products CRUD, orders list & status update.
  - `/api/orders` (`orderRoutes.js`): create, list, cancel, track.
  - `/api/categories` (`categoryRoutes.js`): list categories, category products.
  - `/api/locations` (`locationRoutes.js`): states/UTs, districts, location verification.
  - `/api/notifications` (`notificationRoutes.js`): list notifications (auth), send notification (admin).
  - `/api/admin` (`adminRoutes.js`): admin login, 2FA management, users/sellers/products/expired/reports/archives CRUD.
  - `/api/security` (`securityRoutes.js`) & `/mcp` (`mcpRoutes.js`): admin-only security posture & MCP tools.
  - `/health`, `/health/live`, `/health/db`, `/ready`, `/api/config`, `/sitemap*.xml`, `/robots.txt`.
- **Android-Compatibility Already Present in Backend:**
  - `authController.js` (`L88–103`): detects `x-client-platform: android | ios` and returns `refreshToken` in JSON body (for Keystore-encrypted storage) while keeping `HttpOnly` cookie only for browsers.
  - `csrfProtection.js` (`L6–8`): allows native mobile clients with `x-client-platform: android | ios` since they send explicit `Authorization` / body `refreshToken` rather than ambient browser cookies.
- **Confirmed Backend Gaps:**
  1. **No `/api/v1/*` versioned base paths** mounted in `app.js` (nor `/api/v1/health` / `/api/v1/ready`).
  2. **Google OAuth single audience:** `backend/services/googleAuthService.js` validates against a single `env.googleClientId`. Android apps often use an Android OAuth client or pass tokens requiring Web Server Client ID + optional allowlisted Android Client IDs (`audience: [...]`).
  3. **Image storage on local disk:** `uploadMiddleware.js` writes `.webp` + `_thumb.webp` to `./uploads/`. Needs clear object-storage abstraction/strategy (S3 / Cloudflare R2) before scaling beyond a single backend instance, plus ensuring absolute/CDN URL resolution works seamlessly for Android clients.

### 2.3 Database Architecture (`backend/config/schema.sql` + `0001`–`0010`)
- **18 Core Tables + Migration Registry:**
  - Identity & Sessions: `users` (`customer | seller | admin`), `refresh_tokens` (family rotation + reuse revocation), `token_blacklist`, `admin`, `admin_2fa`, `admin_2fa_recovery_codes`, `admin_2fa_challenges`.
  - Marketplace Core: `sellers` (`pending | approved | rejected`, lat/lng), `categories`, `products` (with `idx_products_status_created_id`, `idx_products_status_price_id`, `idx_products_status_discount_id`, `idx_products_status_cat_created_id`, `idx_products_ft` FULLTEXT), `offers`, `locations`, `india_states_reference`.
  - Transactions & Ops (Zero Payments): `orders`, `order_items`, `notifications`, `product_reports`, `admin_report_archives` (AES-256-GCM envelope keys).
- **Schema Notes:**
  - All critical business rules (no negative/exceeding MRP price, no payment tables/columns, foreign key integrity, soft-delete metadata) live strictly in MySQL and backend controllers.
  - If multi-image support per product is needed for Android/Web later, an additive `product_images` migration (`0011`) can be added safely without altering `products.image_url`.

---

## 3. Deliverable B — Recommended Target Architecture

```text
   ┌───────────────────────────┐         ┌──────────────────────────────────────┐
   │   REACT WEBSITE (Vercel)  │         │     ANDROID APP (Kotlin / Compose)   │
   │   https://bylot.in        │         │     Retrofit + OkHttp Authenticator  │
   │   HttpOnly Cookie + CSRF  │         │     Keystore-Encrypted Refresh Token │
   └─────────────┬─────────────┘         └──────────────────┬───────────────────┘
                 │                                          │
                 │  HTTPS /api/v1/*                         │  HTTPS /api/v1/*
                 │  (+ /api/* proxy/CORS)                   │  (x-client-platform: android)
                 └────────────────────┬─────────────────────┘
                                      ▼
                     ┌────────────────────────────────┐
                     │   CENTRAL API (api.bylot.in)   │
                     │   Node.js 22 + Express 4       │
                     │   Helmet • CORS • Rate Limits  │
                     └────────────────┬───────────────┘
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          ▼                           ▼                           ▼
   ┌──────────────┐          ┌─────────────────┐         ┌─────────────────┐
   │  Routes &    │          │  Auth & Media   │         │  Admin & Audit  │
   │  Controllers │          │  (Google OAuth, │         │  (2FA TOTP,     │
   │  /api/v1/*   │          │   Sharp WebP)   │         │   AES-256-GCM)  │
   └──────┬───────┘          └────────┬────────┘         └─────────────────┘
          │                           │
          ▼                           ▼
   ┌──────────────────┐      ┌──────────────────────┐
   │  Private MySQL 8 │      │  Persistent Storage  │
   │  (Managed DB /   │      │  Volume or S3/R2 CDN │
   │   Docker Volume) │      │  for /uploads/*.webp │
   └──────────────────┘      └──────────────────────┘
```

---

## 4. Open Decisions & Approval Required Before Phase 3+

Before making modifications in Phases 3–8, please confirm:

1. **Android Project Location / Choice:**  
   There is currently **no Android project** in `c:\Users\HP\Music\Bylot-main\Bylot-main` (commit `3048f04` previously removed `android-retrofit-example/`). Should we:
   - **(A)** Restore & upgrade the Kotlin + Jetpack Compose + Retrofit project from prior git commit `fda5f79` to full integration with `/api/v1/*`, **or**
   - **(B)** Inspect a separate Android folder on your machine (please provide the path)?
2. **Versioned API Prefix (`/api/v1/*`):**  
   Approve dual-mounting `/api/v1/*` alongside existing `/api/*` in `backend/app.js` so existing website routes stay 100% backward compatible while Android & Web standardize on `/api/v1/*`?
3. **Google OAuth & Image Storage:**  
   Approve supporting an allowlist of Web + Android OAuth client IDs in `GOOGLE_CLIENT_ID` / `GOOGLE_ANDROID_CLIENT_IDS` and keeping local persistent WebP storage with an optional S3/R2 storage driver?
